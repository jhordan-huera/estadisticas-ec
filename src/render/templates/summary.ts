// 3. Resumen de la fecha en forma de tablero: todos los resultados y, abajo, las cifras de la fecha.

import type { SummaryView } from '../../content/views.ts';
import { boardNameSize, boardRow, boardTitle, type BoardCell } from '../../design/components/board.ts';
import { frame, type BrandInfo } from '../../design/components/brand.ts';
import { h, line, type VNode } from '../../design/h.ts';
import { fonts, palette, surface, type Format } from '../../design/tokens.ts';
import { bodyHeight, contentWidth, isCompact } from './common.ts';

export function summaryTemplate(view: SummaryView, format: Format, brand: BrandInfo): VNode {
  const width = contentWidth(format);
  const compact = isCompact(format);
  const s = view.summary;
  const stripHeight = compact ? 96 : 120;
  const stripGap = compact ? 16 : 24;
  const gap = compact ? 8 : 14;
  const n = Math.max(1, view.results.length);
  const rowOuter = Math.min(compact ? 88 : 116, Math.floor((bodyHeight(format) - stripHeight - stripGap - (n - 1) * gap) / n));
  const barHeight = rowOuter - 10;
  const nameSize = boardNameSize(view.results.flatMap((r) => [r.home, r.away]), width, barHeight);

  const cellFor = (r: SummaryView['results'][number]): BoardCell =>
    r.pending
      ? { label: r.match.status === 'postponed' ? 'APLAZADO' : 'PENDIENTE', value: '—', tone: 'off' }
      : { label: 'FINAL', value: `${r.match.homeScore} - ${r.match.awayScore}`, tone: 'final' };

  const rows = h(
    'div',
    { flexDirection: 'column', flexGrow: 1, justifyContent: 'center', gap },
    view.results.map((r) =>
      boardRow({
        home: r.home,
        away: r.away,
        width,
        height: barHeight,
        nameSize,
        cell: cellFor(r),
      }),
    ),
  );

  const stat = (value: string, label: string) =>
    h(
      'div',
      { flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexGrow: 1 },
      h('div', { fontFamily: fonts.display, fontWeight: 800, fontSize: Math.round(stripHeight * 0.44), lineHeight: 1, color: palette.paper }, value),
      line(label.toUpperCase(), { fontFamily: fonts.display, fontWeight: 700, fontSize: compact ? 15 : 18, letterSpacing: 1.5, color: palette.muted, marginTop: 6 }),
    );
  const divider = () => h('div', { width: 1, height: Math.round(stripHeight * 0.55), backgroundColor: 'rgba(255, 255, 255, 0.16)' });
  const strip = h(
    'div',
    { width, height: stripHeight, marginTop: stripGap, alignItems: 'center', backgroundColor: surface.bar, borderTop: `3px solid ${palette.accent}` },
    stat(String(s.goals), 'goles'),
    divider(),
    stat(s.averageGoals.toFixed(2).replace('.', ','), 'por partido'),
    divider(),
    stat(String(s.homeWins), 'ganó el local'),
    divider(),
    stat(String(s.draws), 'empates'),
    divider(),
    stat(String(s.awayWins), 'ganó la visita'),
  );

  const kicker = view.kicker.includes(s.matchday.label) ? view.kicker.replace(s.matchday.label, 'Resultados') : `${view.kicker} · Resultados`;
  return frame({ format, brand, competition: view.competition, kicker, title: boardTitle(s.matchday.label), body: [rows, strip] });
}
