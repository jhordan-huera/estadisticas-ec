import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PostKind } from '../../src/core/config.ts';
import { standingsView } from '../../src/content/views.ts';
import { planCandidates } from '../../src/scheduler/planner.ts';
import type { StatLineup } from '../../src/stats/types.ts';
import { A, B, C, D, ctxFor, event, match, player, season } from '../helpers.ts';

const ALL: PostKind[] = ['cartelera', 'resultado', 'resumen', 'tabla', 'goleadores', 'equipo', 'duelo', 'alineaciones'];
const config = { ventanaDias: 3, anticipacionCarteleraHoras: 72, anticipacionPreviaHoras: 24 };

// Fecha 1: sábado 7 y domingo 8 de marzo (hora de Ecuador = UTC-5). Fecha 2: sábado 14.
function scenario() {
  return season([
    match(A, B, [2, 0], '2026-03-07T20:00:00Z', { round: 1, id: 1 }),
    match(C, D, [1, 1], '2026-03-08T20:00:00Z', { round: 1, id: 2 }),
    match(B, C, null, '2026-03-14T20:00:00Z', { round: 2, id: 3 }),
    match(D, A, null, '2026-03-14T23:00:00Z', { round: 2, id: 4 }),
  ]);
}

function plan(now: string, opts: { snapshots?: Map<string, string>; kinds?: PostKind[]; data?: ReturnType<typeof season> } = {}) {
  return planCandidates({
    ctx: ctxFor(opts.data ?? scenario()),
    now: new Date(now),
    kinds: new Set(opts.kinds ?? ALL),
    config,
    snapshots: opts.snapshots ?? new Map(),
  });
}

const keys = (cs: { dedupeKey: string }[]) => cs.map((c) => c.dedupeKey).sort();

describe('planificador', () => {
  it('tras completarse la fecha encola resultados, resumen y tabla', () => {
    const cs = plan('2026-03-09T03:00:00Z'); // domingo 8, 22:00 en Ecuador
    const kinds = new Set(cs.map((c) => c.kind));
    assert.ok(kinds.has('resultado') && kinds.has('resumen') && kinds.has('tabla'));
    assert.deepEqual(keys(cs.filter((c) => c.kind === 'resultado')), ['resultado:prueba:1', 'resultado:prueba:2']);
    assert.equal(cs.find((c) => c.kind === 'resumen')?.dedupeKey, 'resumen:prueba:1:1');
  });

  it('respeta las prioridades: resultado antes que tabla, y equipo al final', () => {
    const cs = plan('2026-03-09T03:00:00Z');
    const p = (k: PostKind) => cs.find((c) => c.kind === k)?.priority ?? Infinity;
    assert.ok(p('resultado') < p('resumen'));
    assert.ok(p('resumen') < p('tabla'));
  });

  it('no publica contenido viejo fuera de la ventana de días', () => {
    const cs = plan('2026-03-13T12:00:00Z', { kinds: ['resultado', 'resumen'] });
    assert.equal(cs.length, 0);
  });

  it('no repite la tabla si su huella coincide con la última publicada', () => {
    const data = scenario();
    const fp = standingsView(ctxFor(data)).fingerprint;
    const cs = plan('2026-03-09T03:00:00Z', { data, snapshots: new Map([['tabla:prueba:2026', fp]]), kinds: ['tabla'] });
    assert.equal(cs.length, 0);
  });

  it('espera a que terminen los partidos del día antes de publicar la tabla', () => {
    // Domingo 8, 12:00 en Ecuador: A-B ya se jugó, pero C-D empieza a las 15:00.
    const data = season([
      match(A, B, [2, 0], '2026-03-07T20:00:00Z', { round: 1 }),
      match(C, D, null, '2026-03-08T20:00:00Z', { round: 1 }),
    ]);
    assert.equal(plan('2026-03-08T17:00:00Z', { data, kinds: ['tabla'] }).length, 0);
    // A las 23:00 (ya sin partidos pendientes ese día) sí se publica.
    data.matches[1] = { ...data.matches[1]!, status: 'finished', homeScore: 1, awayScore: 0 };
    assert.equal(plan('2026-03-09T04:00:00Z', { data, kinds: ['tabla'] }).length, 1);
  });

  it('no publica la tabla mientras la fecha tenga partidos por jugar, aunque sean otro día', () => {
    // A-B el sábado 7 ya terminó; C-D es el lunes 9. El sábado por la noche no hay tabla.
    const data = season([
      match(A, B, [2, 0], '2026-03-07T20:00:00Z', { round: 1 }),
      match(C, D, null, '2026-03-09T20:00:00Z', { round: 1 }),
    ]);
    assert.equal(plan('2026-03-08T03:00:00Z', { data, kinds: ['tabla'] }).length, 0);
  });

  it('a la hora de inicio, un partido que la fuente aún da como programado cuenta como pendiente', () => {
    const data = season([
      match(A, B, [2, 0], '2026-03-07T20:00:00Z', { round: 1 }),
      match(C, D, null, '2026-03-08T20:30:00Z', { round: 1 }),
    ]);
    assert.equal(plan('2026-03-08T20:30:32Z', { data, kinds: ['tabla'] }).length, 0);
  });

  it('no publica la tabla con un partido en juego', () => {
    const data = scenario();
    data.matches[1] = { ...data.matches[1]!, status: 'live' };
    assert.equal(plan('2026-03-09T03:00:00Z', { data, kinds: ['tabla'] }).length, 0);
  });

  it('encola la cartelera dentro de las 72 h previas al inicio de la fecha', () => {
    assert.equal(plan('2026-03-10T12:00:00Z', { kinds: ['cartelera'] }).length, 0); // faltan 104 h
    const cs = plan('2026-03-12T12:00:00Z', { kinds: ['cartelera'] }); // faltan 56 h
    assert.equal(cs[0]?.dedupeKey, 'cartelera:prueba:1:2');
    assert.equal(cs[0]?.expiresAt, '2026-03-14T20:00:00Z');
  });

  it('encola previas solo para partidos de las próximas 24 h y vencen al empezar', () => {
    const cs = plan('2026-03-14T01:00:00Z', { kinds: ['duelo'] });
    assert.deepEqual(keys(cs), ['duelo:prueba:3', 'duelo:prueba:4']);
    assert.equal(cs.find((c) => c.dedupeKey === 'duelo:prueba:3')?.expiresAt, '2026-03-14T20:00:00Z');
  });

  it('elige para la radiografía al equipo con la mejor historia de la fecha y guarda el motivo', () => {
    const data = season([
      match(A, B, [1, 0], '2026-03-01T20:00:00Z', { round: 1 }),
      match(C, D, [0, 0], '2026-03-01T20:00:00Z', { round: 1 }),
      match(A, C, [2, 0], '2026-03-04T20:00:00Z', { round: 2 }),
      match(B, D, [0, 1], '2026-03-04T20:00:00Z', { round: 2 }),
      match(D, A, [0, 3], '2026-03-07T20:00:00Z', { round: 3 }),
      match(B, C, [1, 1], '2026-03-07T20:00:00Z', { round: 3 }),
    ]);
    const cs = plan('2026-03-08T12:00:00Z', { data, kinds: ['equipo'] });
    // A ganó sus 3 partidos y cerró la fecha con un 3-0: la goleada es su mejor motivo.
    assert.deepEqual(cs[0]?.subject, { stageId: 1, round: 3, teamId: A.id, motivo: { kind: 'goleada', value: 3, opponentId: D.id, score: '3-0' } });
  });

  it('con fecha de arranque no publica partidos anteriores aunque estén dentro de la ventana', () => {
    const cs = planCandidates({
      ctx: ctxFor(scenario()),
      now: new Date('2026-03-09T03:00:00Z'),
      kinds: new Set(['resultado', 'resumen']),
      config: { ...config, desde: '2026-03-08T00:00:00-05:00' },
      snapshots: new Map(),
    });
    // A-B (sábado 7) queda fuera; C-D (domingo 8) y el resumen de la fecha (que termina el 8) entran.
    assert.deepEqual(keys(cs), ['resultado:prueba:2', 'resumen:prueba:1:1']);
  });

  it('escalona las previas de partidos que coinciden (45 min entre una y otra)', () => {
    // Cuatro partidos el domingo 15 a las 15:00 de Ecuador (20:00Z): sus previas, el sábado desde las 15:00.
    const data = season([
      match(A, B, null, '2026-03-15T20:00:00Z', { id: 11 }),
      match(C, D, null, '2026-03-15T20:00:00Z', { id: 12 }),
      match(B, C, null, '2026-03-15T20:00:00Z', { id: 13 }),
      match(D, A, null, '2026-03-15T20:00:00Z', { id: 14 }),
    ]);
    const cs = plan('2026-03-14T20:00:00Z', { data, kinds: ['duelo'] });
    assert.deepEqual(
      cs.map((c) => c.scheduledFor),
      ['2026-03-14T20:00:00Z', '2026-03-14T20:45:00Z', '2026-03-14T21:30:00Z', '2026-03-14T22:15:00Z'],
    );
  });

  it('no publica de madrugada: lo que cae fuera de 08:00–23:00 espera a las 08:00 (salvo resultados)', () => {
    // Domingo 8 a las 23:30 de Ecuador (04:30Z del lunes): la tabla pasa al lunes 08:00 (13:00Z).
    const data = season([match(A, B, [2, 0], '2026-03-09T03:00:00Z', { round: 1 }), match(C, D, [1, 1], '2026-03-09T03:00:00Z', { round: 1 })]);
    const cs = plan('2026-03-09T04:30:00Z', { data, kinds: ['tabla', 'resultado'] });
    assert.equal(cs.find((c) => c.kind === 'tabla')?.scheduledFor, '2026-03-09T13:00:00Z');
    assert.ok(cs.filter((c) => c.kind === 'resultado').every((c) => c.scheduledFor === '2026-03-09T04:30:00Z'));
  });

  it('al cerrar la fecha escalona: resultado y tabla ya, resumen +1 h, goleadores +2 h, equipo a las 10:00 del día siguiente', () => {
    const m1 = match(A, B, [1, 0], '2026-03-01T20:00:00Z', { round: 1 });
    const m2 = match(A, C, [2, 0], '2026-03-04T20:00:00Z', { round: 2 });
    const m3 = match(D, A, [0, 3], '2026-03-08T20:00:00Z', { round: 3 });
    const m4 = match(B, C, [1, 1], '2026-03-08T20:00:00Z', { round: 3 });
    const data = season([m1, m2, m3, m4, match(C, D, [0, 0], '2026-03-01T20:00:00Z', { round: 1 }), match(B, D, [0, 1], '2026-03-04T20:00:00Z', { round: 2 })], {
      players: new Map([[1, player(1, 'Ana', A.id)]]),
      events: [event(m3, 'goal', A.id, 1, 10)],
    });
    // Domingo 8 a las 17:30 de Ecuador (22:30Z), recién terminada la fecha 3.
    const cs = plan('2026-03-08T22:30:00Z', { data });
    const at = (kind: string) => cs.find((c) => c.kind === kind)?.scheduledFor;
    assert.equal(at('resultado'), '2026-03-08T22:30:00Z');
    assert.equal(at('tabla'), '2026-03-08T22:30:00Z');
    assert.equal(at('resumen'), '2026-03-08T23:30:00Z');
    assert.equal(at('goleadores'), '2026-03-09T00:30:00Z');
    assert.equal(at('equipo'), '2026-03-09T15:00:00Z');
  });

  it('publica las alineaciones en cuanto ambos equipos tienen sus 11 titulares, aun de madrugada', () => {
    const lineup = (teamId: number, starters: number): StatLineup => ({
      teamId,
      formation: '4-4-2',
      players: Array.from({ length: 18 }, (_, i) => ({ playerId: teamId * 100 + i, name: `J${i}`, jersey: String(i + 1), position: null, formationPlace: null, starter: i < starters })),
    });
    // Partido a las 07:00 de Ecuador (12:00Z), fuera del horario habitual de publicación.
    const m = match(A, B, null, '2026-03-14T12:00:00Z', { id: 21 });
    const data = season([m], { lineups: new Map([[21, [lineup(A.id, 11), lineup(B.id, 10)]]]) });
    assert.equal(plan('2026-03-14T11:00:00Z', { data, kinds: ['alineaciones'] }).length, 0);

    data.lineups.set(21, [lineup(A.id, 11), lineup(B.id, 11)]);
    const [c] = plan('2026-03-14T11:00:00Z', { data, kinds: ['alineaciones'] });
    assert.equal(c?.dedupeKey, 'alineaciones:prueba:21');
    assert.equal(c?.scheduledFor, '2026-03-14T11:00:00Z');
    assert.equal(c?.expiresAt, '2026-03-14T12:45:00Z');
    // Pasados 45 minutos de juego ya no tiene sentido.
    data.matches[0] = { ...m, status: 'live' };
    assert.equal(plan('2026-03-14T12:50:00Z', { data, kinds: ['alineaciones'] }).length, 0);
  });

  it('solo produce los tipos habilitados para la competición', () => {
    const cs = plan('2026-03-09T03:00:00Z', { kinds: ['resultado'] });
    assert.ok(cs.every((c) => c.kind === 'resultado'));
  });
});
