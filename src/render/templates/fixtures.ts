// 1. Cartelera de la fecha en forma de tablero: un partido por barra, con la hora de Ecuador.
// Si la fecha ya empezó, cada barra muestra su estado (FINAL, EN VIVO u hora), como en la tele.

import type { FixtureItem, FixturesView } from '../../content/views.ts';
import { boardNameSize, boardRow, boardTitle, type BoardCell } from '../../design/components/board.ts';
import { frame, type BrandInfo } from '../../design/components/brand.ts';
import { h, type VNode } from '../../design/h.ts';
import type { Format } from '../../design/tokens.ts';
import { bodyHeight, contentWidth, isCompact } from './common.ts';

export function fixturesTemplate(view: FixturesView, format: Format, brand: BrandInfo): VNode {
  const width = contentWidth(format);
  const compact = isCompact(format);
  const items = view.days.flatMap((d) => d.items);
  const n = Math.max(1, items.length);
  const gap = compact ? 10 : 16;
  const rowOuter = Math.min(compact ? 106 : 140, Math.floor((bodyHeight(format) - (n - 1) * gap) / n));
  const barHeight = rowOuter - 10;
  const nameSize = boardNameSize(items.flatMap((i) => [i.home, i.away]), width, barHeight);

  const body = h(
    'div',
    { flexDirection: 'column', flexGrow: 1, justifyContent: 'center', gap },
    items.map((item) => boardRow({ home: item.home, away: item.away, width, height: barHeight, nameSize, cell: fixtureCell(item) })),
  );

  const started = items.some((i) => i.status === 'finished' || i.status === 'live');
  const done = items.every((i) => i.status === 'finished' || i.status === 'postponed' || i.status === 'cancelled');
  const piece = !started ? 'Cartelera' : done ? 'Resultados' : 'Así va la fecha';
  const kicker = view.kicker.includes(view.matchday.label) ? view.kicker.replace(view.matchday.label, piece) : `${view.kicker} · ${piece}`;
  return frame({ format, brand, competition: view.competition, kicker, title: boardTitle(view.matchday.label), body });
}

export function fixtureCell(item: FixtureItem): BoardCell {
  const score = `${item.homeScore ?? 0} - ${item.awayScore ?? 0}`;
  switch (item.status) {
    case 'finished':
      return { label: 'FINAL', value: score, tone: 'final' };
    case 'live':
      return { label: 'EN VIVO', value: score, tone: 'live' };
    case 'postponed':
      return { label: 'APLAZADO', value: '—', tone: 'off' };
    case 'suspended':
      return { label: 'SUSPENDIDO', value: score, tone: 'off' };
    case 'cancelled':
      return { label: 'CANCELADO', value: '—', tone: 'off' };
    default:
      return { label: item.dayShort.toUpperCase(), value: item.time.replace(':', 'H'), tone: 'time' };
  }
}
