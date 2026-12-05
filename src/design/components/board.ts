// Fila de tablero, como en los gráficos de las transmisiones:
// escudo · NOMBRE LOCAL · [recuadro con marcador u hora] · NOMBRE VISITANTE · escudo.

import { h, line, type VNode } from '../h.ts';
import { estimateWidth } from '../text-fit.ts';
import { fonts, palette, surface } from '../tokens.ts';
import { teamMark, type TeamVisual } from './team.ts';

/** final: marcador final · live: en juego · time: hora del partido · off: aplazado o suspendido. */
export type BoardTone = 'final' | 'live' | 'time' | 'off';

export interface BoardCell {
  /** Línea pequeña de arriba: "FINAL", "EN VIVO", "DOM 6". */
  label: string;
  /** Línea grande: "3 - 4" o "14H00". */
  value: string;
  tone: BoardTone;
}

export interface BoardRowProps {
  home: TeamVisual;
  away: TeamVisual;
  width: number;
  /** Alto de la barra; el recuadro central sobresale 5 px arriba y abajo. */
  height: number;
  cell: BoardCell;
  /** Tamaño de los nombres (el mismo en todas las filas, ver boardNameSize). */
  nameSize: number;
  highlight?: boolean;
}

const OVERHANG = 5;
const NAME_PAD = 16;

export function boardMetrics(width: number, height: number) {
  const box = Math.max(150, Math.min(196, Math.round(height * 1.7)));
  const slot = height;
  const name = Math.floor((width - 2 * slot - box) / 2) - NAME_PAD;
  return { box, slot, name };
}

/** Mayor tamaño de nombre con el que caben todos los equipos del tablero. */
export function boardNameSize(teams: TeamVisual[], width: number, height: number): number {
  const { name } = boardMetrics(width, height);
  let size = Math.min(48, Math.round(height * 0.42));
  for (const t of teams) {
    while (size > 22 && estimateWidth(t.shortName.toUpperCase(), size, 'display') > name) size -= 1;
  }
  return size;
}

export function boardRow(p: BoardRowProps): VNode {
  const { box, slot, name } = boardMetrics(p.width, p.height);
  const crest = Math.round(p.height * 0.76);
  const teamName = (team: TeamVisual, align: 'left' | 'right') =>
    h(
      'div',
      { width: name + NAME_PAD, height: p.height, alignItems: 'center', justifyContent: align === 'left' ? 'flex-start' : 'flex-end', padding: align === 'left' ? `0 0 0 ${NAME_PAD}px` : `0 ${NAME_PAD}px 0 0` },
      line(team.shortName.toUpperCase(), { fontFamily: fonts.display, fontWeight: 800, fontSize: p.nameSize, letterSpacing: 0.5, color: palette.paper, maxWidth: name }),
    );
  const crestSlot = (team: TeamVisual) => h('div', { width: slot, height: p.height, alignItems: 'center', justifyContent: 'center' }, teamMark(team, crest));

  // El recuadro central es más alto que la barra y la desborda un poco, como en la tele;
  // el margen vertical reserva ese espacio.
  return h(
    'div',
    {
      width: p.width,
      height: p.height,
      margin: `${OVERHANG}px 0`,
      alignItems: 'center',
      backgroundColor: surface.bar,
      border: p.highlight ? `2px solid ${palette.accent}` : '1px solid rgba(255, 255, 255, 0.08)',
    },
    crestSlot(p.home),
    teamName(p.home, 'left'),
    boardCell(p.cell, box, p.height + 2 * OVERHANG),
    teamName(p.away, 'right'),
    crestSlot(p.away),
  );
}

export function boardCell(cell: BoardCell, width: number, height: number): VNode {
  const styles: Record<BoardTone, { bg: string; fg: string; label: string }> = {
    final: { bg: palette.accent, fg: palette.onAccent, label: palette.onAccent },
    time: { bg: palette.accent, fg: palette.onAccent, label: palette.onAccent },
    live: { bg: '#ffffff', fg: '#04101f', label: palette.red },
    off: { bg: 'rgba(255, 255, 255, 0.14)', fg: palette.paper, label: palette.muted },
  };
  const s = styles[cell.tone];
  const labelSize = Math.max(15, Math.round(height * 0.17));
  return h(
    'div',
    { width, height, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', backgroundColor: s.bg, color: s.fg },
    h(
      'div',
      { alignItems: 'center', gap: 6, fontFamily: fonts.display, fontWeight: 800, fontSize: labelSize, letterSpacing: 1.5, lineHeight: 1, color: s.label },
      cell.tone === 'live' ? h('div', { width: Math.round(labelSize * 0.55), height: Math.round(labelSize * 0.55), borderRadius: 99, backgroundColor: palette.red }) : null,
      cell.label,
    ),
    h('div', { fontFamily: fonts.display, fontWeight: 800, fontSize: Math.round(height * 0.44), lineHeight: 1, marginTop: Math.round(height * 0.04), letterSpacing: 1 }, cell.value),
  );
}

/** "Fecha 9" → "FECHA 09", como en los tableros de la tele. */
export function boardTitle(label: string): string {
  return label.replace(/\d+/, (d) => d.padStart(2, '0')).toUpperCase();
}
