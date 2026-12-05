import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fixturesView } from '../../src/content/views.ts';
import { loadConfig } from '../../src/core/config.ts';
import { boardTitle } from '../../src/design/components/board.ts';
import { accents, applyAccent, formats, palette } from '../../src/design/tokens.ts';
import { slidesFor } from '../../src/render/index.ts';
import { fixtureCell } from '../../src/render/templates/fixtures.ts';
import { matchdays } from '../../src/stats/matchday.ts';
import { A, B, C, D, ctxFor, match, season } from '../helpers.ts';

const brand = { name: 'Datazo EC', handle: '@prueba', disclaimer: 'No afiliados a la LigaPro ni a los clubes' };

describe('tablero de la fecha', () => {
  it('cada partido muestra su estado: final, en vivo u hora local', () => {
    const done = match(A, B, [3, 4], '2026-12-05T19:00:00Z');
    const live = match(C, D, [0, 1], '2026-12-05T21:30:00Z', { status: 'live' });
    const later = match(B, C, null, '2026-12-06T19:00:00Z');
    const off = match(D, A, null, '2026-12-06T21:30:00Z', { status: 'postponed' });
    const ctx = ctxFor(season([done, live, later, off]));
    const view = fixturesView(ctx, matchdays(ctx.data)[0]!);
    const cells = view.days.flatMap((d) => d.items).map(fixtureCell);
    assert.deepEqual(cells, [
      { label: 'FINAL', value: '3 - 4', tone: 'final' },
      { label: 'EN VIVO', value: '0 - 1', tone: 'live' },
      // 19:00 UTC son las 14:00 en Ecuador (domingo 6 de diciembre).
      { label: 'DOM 6', value: '14H00', tone: 'time' },
      { label: 'APLAZADO', value: '—', tone: 'off' },
    ]);
  });

  it('el título lleva el número de fecha con dos cifras', () => {
    assert.equal(boardTitle('Fecha 9'), 'FECHA 09');
    assert.equal(boardTitle('Fecha 30'), 'FECHA 30');
    assert.equal(boardTitle('Cuartos de final'), 'CUARTOS DE FINAL');
  });

  it('la cartelera se dibuja en los dos formatos sin errores', () => {
    const ctx = ctxFor(season([match(A, B, null, '2026-12-06T19:00:00Z'), match(C, D, null, '2026-12-06T21:30:00Z')]));
    const view = fixturesView(ctx, matchdays(ctx.data)[0]!);
    for (const f of [formats.vertical, formats.cuadrado]) assert.equal(slidesFor(view, f, brand).length, 1);
  });
});

describe('color de acento', () => {
  it('se puede cambiar a lima y volver al azul', () => {
    applyAccent('lima');
    assert.equal(palette.accent, accents.lima.accent);
    applyAccent('azul');
    assert.equal(palette.accent, accents.azul.accent);
  });

  it('la configuración rechaza un acento desconocido', () => {
    assert.throws(() => loadConfig(process.cwd(), { MARCADOR_ACENTO: 'rosado' }), /marca\.acento/);
    assert.equal(loadConfig(process.cwd(), { MARCADOR_ACENTO: 'lima' }).file.marca.acento, 'lima');
  });
});
