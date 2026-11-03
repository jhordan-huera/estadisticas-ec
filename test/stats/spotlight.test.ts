import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_TABLE_RULES } from '../../src/core/config.ts';
import { matchdays } from '../../src/stats/matchday.ts';
import { pickSpotlight, spotlightCandidates, type SpotlightCandidate } from '../../src/stats/spotlight.ts';
import type { StatMatch } from '../../src/stats/types.ts';
import { A, B, C, D, match, season } from '../helpers.ts';

/** Fechas semanales: cada una con dos partidos el domingo a las 20:00Z. */
function weeks(results: [StatMatch['homeTeamId'], StatMatch['awayTeamId'], number, number][][]) {
  const teams = new Map([A, B, C, D].map((t) => [t.id, t]));
  const ms: StatMatch[] = [];
  results.forEach((week, i) => {
    const day = String(1 + i * 7).padStart(2, '0');
    for (const [h, a, hs, as] of week) ms.push(match(teams.get(h)!, teams.get(a)!, [hs, as], `2026-03-${day}T20:00:00Z`, { round: i + 1 }));
  });
  return season(ms);
}

function candidatesAfterLast(data: ReturnType<typeof season>) {
  const days = matchdays(data);
  return spotlightCandidates(data, DEFAULT_TABLE_RULES, days.at(-1)!);
}

const best = (cs: SpotlightCandidate[], teamId: number) => cs.filter((c) => c.teamId === teamId).sort((a, b) => b.score - a.score)[0];

describe('radiografía de la fecha', () => {
  it('premia a quien corta una racha larga del rival', () => {
    // A gana 4 seguidas; en la fecha 5, B le gana 2-1.
    const data = weeks([
      [[A.id, C.id, 1, 0], [B.id, D.id, 0, 0]],
      [[A.id, D.id, 1, 0], [B.id, C.id, 0, 0]],
      [[C.id, A.id, 0, 1], [D.id, B.id, 0, 0]],
      [[D.id, A.id, 0, 2], [C.id, B.id, 0, 0]],
      [[B.id, A.id, 2, 1], [C.id, D.id, 0, 0]],
    ]);
    const c = best(candidatesAfterLast(data), B.id);
    assert.deepEqual(c?.reason, { kind: 'corto-racha', value: 4, brokenStreak: 'victorias', opponentId: A.id, score: '2-1' });
  });

  it('no repite un equipo de las últimas radiografías, aunque tenga el mejor motivo', () => {
    const cs: SpotlightCandidate[] = [
      { teamId: A.id, reason: { kind: 'racha-victorias', value: 9, record: true }, score: 33.8 },
      { teamId: B.id, reason: { kind: 'goleada', value: 4, opponentId: C.id, score: '4-0' }, score: 16 },
      { teamId: C.id, reason: { kind: 'caida', value: 3 }, score: 7.5 },
    ];
    const positions = new Map([[A.id, 1], [B.id, 2], [C.id, 3]]);
    assert.equal(pickSpotlight(cs, [], positions)?.teamId, A.id);
    assert.equal(pickSpotlight(cs, [D.id, C.id, A.id], positions)?.teamId, B.id);
    // Pasadas 3 radiografías, A vuelve a ser elegible.
    assert.equal(pickSpotlight(cs, [D.id, C.id, B.id, A.id], positions)?.teamId, A.id);
  });

  it('marca récord solo si ningún otro equipo tuvo una racha tan larga', () => {
    // A y B ganan sus 5 partidos (contra C y D): empatan la racha, así que no hay récord.
    const five = Array.from({ length: 5 }, () => [[A.id, C.id, 1, 0], [B.id, D.id, 1, 0]] as [number, number, number, number][]);
    const tied = candidatesAfterLast(weeks(five));
    assert.equal(best(tied, A.id)?.reason.kind, 'racha-victorias');
    assert.equal(best(tied, A.id)?.reason.record, undefined);
    // Si B empata la última, A queda solo con 5 y sí es récord.
    const solo = candidatesAfterLast(weeks([...five.slice(0, 4), [[A.id, C.id, 1, 0], [B.id, D.id, 0, 0]]]));
    assert.equal(best(solo, A.id)?.reason.record, true);
  });

  it('en las primeras fechas no cuenta los movimientos de la tabla', () => {
    const data = weeks([[[A.id, B.id, 1, 0], [C.id, D.id, 0, 0]], [[B.id, A.id, 3, 0], [D.id, C.id, 0, 0]]]);
    const kinds = candidatesAfterLast(data).map((c) => c.reason.kind);
    assert.ok(!kinds.includes('subida') && !kinds.includes('caida') && !kinds.includes('nuevo-lider'));
  });
});
