// 8. Alineaciones confirmadas: carrusel con una imagen por equipo, primero el local.
// A la izquierda, la cancha (el equipo ataca hacia arriba: arquero abajo) con la formación
// debajo; a la derecha, un panel con el escudo, los suplentes y el DT (si está cargado).

import { Resvg } from '@resvg/resvg-js';
import type { LineupKit, LineupSide, LineupsView } from '../../content/views.ts';
import { frame, type BrandInfo } from '../../design/components/brand.ts';
import { teamMark } from '../../design/components/team.ts';
import { luminance, readableOn } from '../../design/color.ts';
import { h, img, line, type VNode } from '../../design/h.ts';
import { estimateWidth, fitSize } from '../../design/text-fit.ts';
import { fonts, palette, type, type Format } from '../../design/tokens.ts';
import type { StatLineupPlayer } from '../../stats/types.ts';
import { bodyHeight, capitalize, contentWidth, isCompact } from './common.ts';

const KICKER_SPACING = 3;
/** Fondo de las etiquetas con nombres (azul marino casi opaco, como en las pizarras de TV). */
const PILL = '#081226';
const PILL_BORDER = '1px solid rgba(255, 255, 255, 0.14)';

export function lineupSlides(view: LineupsView, format: Format, brand: BrandInfo): VNode[] {
  return [
    teamSlide(view, view.home, view.away, 'local', 1, format, brand),
    teamSlide(view, view.away, view.home, 'visitante', 2, format, brand),
  ];
}

/** Compatibilidad con el render de una sola imagen: la del local. */
export function lineupsTemplate(view: LineupsView, format: Format, brand: BrandInfo): VNode {
  return lineupSlides(view, format, brand)[0]!;
}

function teamSlide(view: LineupsView, side: LineupSide, rival: LineupSide, label: string, n: number, format: Format, brand: BrandInfo): VNode {
  const width = contentWidth(format);
  const compact = isCompact(format);
  const height = bodyHeight(format);
  const gap = compact ? 16 : 20;
  const pillHeight = compact ? 46 : 56;
  const pillGap = compact ? 10 : 14;
  const pitchHeight = height - pillHeight - pillGap;
  // La cancha conserva una proporción cercana a la real (68 x 105); el resto es para el panel.
  const pitchWidth = Math.min(Math.round(pitchHeight / 1.45), Math.round(width * 0.64));
  const panelWidth = width - pitchWidth - gap;

  const body = h(
    'div',
    { width, height, gap },
    h('div', { flexDirection: 'column', width: pitchWidth, gap: pillGap }, pitch(side, pitchWidth, pitchHeight, compact), formationPill(side.formation, pitchWidth, pillHeight)),
    sidePanel(side, rival, panelWidth, height, compact),
  );
  return frame({ format, brand, competition: view.competition, kicker: kickerFor(view, n, width), title: `Alineación ${label}`, titleAccent: label, body });
}

/** Fecha, día y hora con el contador del carrusel; si no cabe, se omite el día de la semana. */
function kickerFor(view: LineupsView, n: number, width: number): string {
  const pager = `${n}/2`;
  const full = [view.kicker, `${capitalize(view.dateLabel)} ${view.time}`, pager].filter(Boolean).join(' · ');
  const size = type.small + 2;
  if (estimateWidth(full, size, 'display') + full.length * KICKER_SPACING <= width) return full;
  return [view.kicker, view.time, pager].filter(Boolean).join(' · ');
}

// ── Cancha ────────────────────────────────────────────────────────────────

function pitch(side: LineupSide, W: number, H: number, compact: boolean): VNode {
  return h(
    'div',
    {
      position: 'relative',
      width: W,
      height: H,
      flexShrink: 0,
      borderRadius: 10,
      overflow: 'hidden',
      backgroundImage: `url(${pitchImage(W, H)})`,
      backgroundSize: `${W}px ${H}px`,
    },
    placePlayers(side, W, H, compact ? 50 : 62),
  );
}

const pitchCache = new Map<string, string>();

/** Césped a rayas y líneas reglamentarias (medidas de 68 x 105 m llevadas al tamaño de la cancha). */
function pitchImage(W: number, H: number): string {
  const key = `${W}x${H}`;
  const cached = pitchCache.get(key);
  if (cached) return cached;
  const inset = 18;
  const sx = (W - 2 * inset) / 68;
  const sy = (H - 2 * inset) / 105;
  const X = (m: number) => Math.round((inset + m * sx) * 10) / 10;
  const Y = (m: number) => Math.round((inset + m * sy) * 10) / 10;
  const stroke = 'fill="none" stroke="#ffffff" stroke-opacity="0.9" stroke-width="3"';
  const bands = 12;
  const stripes = Array.from({ length: bands }, (_, i) => `<rect x="0" y="${(H / bands) * i}" width="${W}" height="${H / bands + 1}" fill="${i % 2 ? '#4a8752' : '#53935b'}"/>`).join('');
  const rect = (x0: number, y0: number, x1: number, y1: number) => `<rect x="${X(x0)}" y="${Y(y0)}" width="${X(x1) - X(x0)}" height="${Y(y1) - Y(y0)}" ${stroke}/>`;
  const dot = (x: number, y: number) => `<circle cx="${X(x)}" cy="${Y(y)}" r="4" fill="#ffffff" fill-opacity="0.9"/>`;
  const r = 9.15;
  const rx = r * sx;
  const ry = r * sy;
  // Medialuna: la parte del círculo del penal que queda fuera del área grande.
  const t = Math.asin((16.5 - 11) / r);
  const cosT = Math.cos(t) * r;
  const sinT = Math.sin(t) * r;
  const corner = 1.8;
  const crx = corner * sx;
  const cry = corner * sy;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
${stripes}
${rect(0, 0, 68, 105)}
<line x1="${X(0)}" y1="${Y(52.5)}" x2="${X(68)}" y2="${Y(52.5)}" ${stroke}/>
<ellipse cx="${X(34)}" cy="${Y(52.5)}" rx="${rx}" ry="${ry}" ${stroke}/>
${dot(34, 52.5)}
${rect(34 - 20.16, 0, 34 + 20.16, 16.5)}${rect(34 - 9.16, 0, 34 + 9.16, 5.5)}${dot(34, 11)}
${rect(34 - 20.16, 105 - 16.5, 34 + 20.16, 105)}${rect(34 - 9.16, 105 - 5.5, 34 + 9.16, 105)}${dot(34, 94)}
<path d="M ${X(34 + cosT)} ${Y(11 + sinT)} A ${rx} ${ry} 0 0 1 ${X(34 - cosT)} ${Y(11 + sinT)}" ${stroke}/>
<path d="M ${X(34 - cosT)} ${Y(94 - sinT)} A ${rx} ${ry} 0 0 1 ${X(34 + cosT)} ${Y(94 - sinT)}" ${stroke}/>
<path d="M ${X(0)} ${Y(corner)} A ${crx} ${cry} 0 0 0 ${X(corner)} ${Y(0)}" ${stroke}/>
<path d="M ${X(68 - corner)} ${Y(0)} A ${crx} ${cry} 0 0 0 ${X(68)} ${Y(corner)}" ${stroke}/>
<path d="M ${X(0)} ${Y(105 - corner)} A ${crx} ${cry} 0 0 1 ${X(corner)} ${Y(105)}" ${stroke}/>
<path d="M ${X(68 - corner)} ${Y(105)} A ${crx} ${cry} 0 0 1 ${X(68)} ${Y(105 - corner)}" ${stroke}/>
</svg>`;
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: W }, font: { loadSystemFonts: false } }).render().asPng();
  const uri = `data:image/png;base64,${Buffer.from(png).toString('base64')}`;
  pitchCache.set(key, uri);
  return uri;
}

interface Spot {
  player: StatLineupPlayer;
  x: number;
  y: number;
  keeper: boolean;
  row: number;
}

const LABEL_PADDING = 16;
const LABEL_GAP = 8;

/** El arquero junto al arco de abajo y cada línea más arriba; dentro de la fila, de banda izquierda a derecha. */
function placePlayers(side: LineupSide, W: number, H: number, baseSize: number): VNode[] {
  // El apellido va debajo de la camiseta: la fila del arquero se sube para que no toque el borde.
  const bottom = H - H * 0.06 - baseSize * 1.25;
  const top = H * 0.1;
  const rows = side.rows;
  const step = (bottom - top) / Math.max(1, rows.length - 1);
  // Con muchas líneas (4-1-2-1-2) se achican las camisetas para que no se pisen.
  const size = Math.min(baseSize, Math.floor((step - 6) / 1.95));
  const shirt = shirtSize(size);
  const maxName = Math.round(size * 0.42);
  const labelHeight = Math.round(maxName * 1.25) + 6;
  // En líneas de 4 o 5, los de las bandas van más adelantados, como en las pizarras: se ve natural y
  // además separa en altura las etiquetas de jugadores vecinos.
  const maxLift = Math.max(0, step - shirt.height - labelHeight - 10);
  const spots: Spot[] = [];
  rows.forEach((row, i) => {
    const n = row.length;
    row.forEach((player, j) => {
      const edge = Math.min(j, n - 1 - j);
      const share = n >= 4 ? (edge === 0 ? 0.34 : n >= 5 && edge === 1 ? 0.15 : 0) : 0;
      spots.push({ player, x: (W * (j + 1)) / (n + 1), y: bottom - i * step - Math.min(maxLift, share * step), keeper: i === 0, row: i });
    });
  });

  const nameSize = uniformNameSize(spots, W, maxName, Math.max(14, Math.round(size * 0.28)), labelHeight);
  const keeperKit = goalkeeperKit(side.kit);
  return spots.map((s) => {
    const room = labelRoom(s, spots, W, labelHeight);
    return h(
      'div',
      { position: 'absolute', left: s.x - room / 2, top: s.y - shirt.height / 2, width: room, flexDirection: 'column', alignItems: 'center', gap: 5 },
      jersey(s.keeper ? keeperKit : side.kit, s.player.jersey, size),
      namePill(s.player.name, nameSize, room),
    );
  });
}

/** Vecinos de la misma línea cuyas etiquetas quedan a la misma altura (podrían pisarse). */
function sameHeightNeighbours(s: Spot, spots: Spot[], labelHeight: number): Spot[] {
  return spots.filter((o) => o !== s && o.row === s.row && Math.abs(o.y - s.y) < labelHeight + 6);
}

/** Ancho máximo de la etiqueta: hasta la mitad del camino al vecino más cercano y sin salirse de la cancha. */
function labelRoom(s: Spot, spots: Spot[], W: number, labelHeight: number): number {
  let room = 2 * (Math.min(s.x, W - s.x) - 6);
  for (const o of sameHeightNeighbours(s, spots, labelHeight)) room = Math.min(room, 2 * Math.abs(o.x - s.x) - LABEL_GAP);
  return Math.max(60, Math.floor(Math.min(room, 260)));
}

/**
 * Un solo tamaño de apellido para todo el equipo (tamaños dispares se ven desprolijos): el mayor
 * con el que ninguna etiqueta pisa a su vecina ni se sale de la cancha.
 */
function uniformNameSize(spots: Spot[], W: number, max: number, min: number, labelHeight: number): number {
  const perPoint = (name: string) => estimateWidth(name, 1, 'display');
  let size = max;
  for (const s of spots) {
    size = Math.min(size, (2 * (Math.min(s.x, W - s.x) - 6) - LABEL_PADDING) / perPoint(s.player.name));
    for (const o of sameHeightNeighbours(s, spots, labelHeight)) {
      if (o.x <= s.x) continue;
      const chars = (perPoint(s.player.name) + perPoint(o.player.name)) / 2;
      size = Math.min(size, (o.x - s.x - LABEL_PADDING - LABEL_GAP) / chars);
    }
  }
  return Math.max(min, Math.floor(size));
}

function namePill(name: string, size: number, maxWidth: number): VNode {
  return line(name, {
    maxWidth,
    padding: `3px ${LABEL_PADDING / 2}px`,
    borderRadius: 6,
    backgroundColor: PILL,
    border: PILL_BORDER,
    fontFamily: fonts.display,
    fontWeight: 700,
    fontSize: size,
    color: palette.paper,
  });
}

/**
 * El arquero siempre viste distinto que sus compañeros. La fuente no informa su camiseta, así que
 * se dibuja en un neutro que contraste con la del equipo (claro si el equipo viste oscuro y al revés).
 */
function goalkeeperKit(kit: LineupKit): LineupKit {
  const fill = luminance(kit.fill) > 0.45 ? '#2b313b' : '#e9edf2';
  const number = readableOn(fill);
  return { fill, number, trim: number };
}

function formationPill(formation: string | null, width: number, height: number): VNode {
  return h(
    'div',
    { width, height, justifyContent: 'center', flexShrink: 0 },
    h(
      'div',
      { height, alignItems: 'center', gap: 14, padding: '0 26px', backgroundColor: PILL, border: PILL_BORDER, borderRadius: 10 },
      line('FORMACIÓN', { fontFamily: fonts.display, fontWeight: 700, fontSize: Math.round(height * 0.36), letterSpacing: 2, color: palette.muted }),
      line(formation ?? 'Sin dato', { fontFamily: fonts.display, fontWeight: 800, fontSize: Math.round(height * 0.6), letterSpacing: 1, color: palette.accent }),
    ),
  );
}

// ── Panel lateral: escudo, suplentes y DT ─────────────────────────────────

function sidePanel(side: LineupSide, rival: LineupSide, W: number, H: number, compact: boolean): VNode {
  const pad = compact ? 16 : 22;
  const inner = W - 2 * pad;
  const gap = compact ? 12 : 16;
  const crest = compact ? 92 : 128;
  const name = side.team.shortName.toUpperCase();
  const nameSize = fitSize(name, inner, compact ? 32 : 40, 22, 'display');
  const rivalSize = compact ? 22 : 26;
  const headHeight = crest + 8 + Math.round(nameSize * 1.05) + 8 + rivalSize + 4;
  const labelHeight = compact ? 34 : 40;
  const coachHeight = side.coach ? labelHeight + 8 + labelHeight : 0;
  const listHeight = H - 2 * pad - headHeight - labelHeight - (side.coach ? coachHeight + gap : 0) - 2 * gap;

  const head = h(
    'div',
    { flexDirection: 'column', alignItems: 'center', width: inner, flexShrink: 0 },
    teamMark(side.team, crest),
    line(name, { fontFamily: fonts.display, fontWeight: 800, fontSize: nameSize, lineHeight: 1.05, color: palette.paper, marginTop: 8, maxWidth: inner }),
    h(
      'div',
      { alignItems: 'center', gap: 8, marginTop: 8, height: rivalSize + 4 },
      line('VS', { fontFamily: fonts.display, fontWeight: 700, fontSize: Math.round(rivalSize * 0.8), letterSpacing: 2, color: palette.muted }),
      teamMark(rival.team, rivalSize),
      line(rival.team.shortName, { fontFamily: fonts.display, fontWeight: 700, fontSize: Math.round(rivalSize * 0.85), color: palette.muted, maxWidth: inner - rivalSize - 60 }),
    ),
  );

  return h(
    'div',
    {
      width: W,
      height: H,
      flexDirection: 'column',
      alignItems: 'center',
      gap,
      padding: `${pad}px`,
      borderRadius: 10,
      // Degradé verde azulado → azul, en la línea de las pizarras de alineación.
      backgroundImage: 'linear-gradient(180deg, rgba(16, 72, 76, 0.94) 0%, rgba(14, 40, 96, 0.94) 100%)',
      border: PILL_BORDER,
    },
    head,
    tag('Suplentes', labelHeight),
    benchList(side, inner, listHeight, compact),
    side.coach
      ? h('div', { flexDirection: 'column', alignItems: 'center', gap: 8, flexShrink: 0 }, tag('DT', labelHeight), namePill(side.coach, Math.round(labelHeight * 0.55), inner))
      : null,
  );
}

function tag(text: string, height: number): VNode {
  return h(
    'div',
    { height, alignItems: 'center', padding: '0 18px', borderRadius: 8, backgroundColor: palette.accent, color: palette.onAccent, flexShrink: 0 },
    line(text.toUpperCase(), { fontFamily: fonts.display, fontWeight: 800, fontSize: Math.round(height * 0.58), letterSpacing: 2 }),
  );
}

/** Suplentes con su camiseta y dorsal; si son muchos, se achican hasta entrar. */
function benchList(side: LineupSide, width: number, height: number, compact: boolean): VNode {
  const n = Math.max(1, side.bench.length);
  const rowHeight = Math.max(28, Math.min(compact ? 48 : 58, Math.floor(height / n)));
  const size = Math.min(compact ? 34 : 42, Math.floor((rowHeight - 4) / 1.25));
  const shirtWidth = shirtSize(size).width;
  const fontSize = Math.min(compact ? 20 : 24, Math.round(rowHeight * 0.44));
  const fits = Math.max(1, Math.floor(height / rowHeight));
  const shown = side.bench.length > fits ? side.bench.slice(0, fits - 1) : side.bench;
  const hidden = side.bench.length - shown.length;
  return h(
    'div',
    { flexDirection: 'column', width, height, justifyContent: 'center', flexShrink: 0, overflow: 'hidden' },
    shown.map((p) =>
      h('div', { alignItems: 'center', gap: 10, height: rowHeight, paddingLeft: 4 }, jersey(side.kit, p.jersey, size), namePill(p.name, fontSize, width - shirtWidth - 20)),
    ),
    hidden > 0 ? line(`+${hidden} más`, { height: rowHeight, alignItems: 'center', paddingLeft: shirtWidth + 14, fontSize, color: palette.muted }) : null,
    side.bench.length === 0 ? line('Sin suplentes informados', { fontSize, color: palette.muted, alignSelf: 'center' }) : null,
  );
}

// ── Camiseta ──────────────────────────────────────────────────────────────

// Silueta de camiseta (cuello redondo y mangas cortas) en una caja de 100 × 100.
const SHIRT_PATH = 'M34 8 L8 24 L17 42 L26 36 L26 94 L74 94 L74 36 L83 42 L92 24 L66 8 Q50 22 34 8 Z';
const COLLAR_PATH = 'M34 8 Q50 22 66 8';

function shirtSize(size: number): { width: number; height: number } {
  return { width: Math.round(size * 1.3), height: Math.round(size * 1.25) };
}

/** Camiseta con los colores del partido; el dorsal va encima con la tipografía de la marca. */
function jersey(kit: LineupKit, number: string | null, size: number): VNode {
  const { width, height } = shirtSize(size);
  // Una camiseta clara se perdería sobre el césped con borde blanco: lleva borde oscuro.
  const outline = luminance(kit.fill) > 0.6 ? '#1c2633' : '#ffffff';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${width}" height="${height}" preserveAspectRatio="none">` +
    `<path d="${SHIRT_PATH}" fill="${kit.fill}" stroke="${outline}" stroke-width="4" stroke-linejoin="round"/>` +
    `<path d="${COLLAR_PATH}" fill="none" stroke="${kit.trim}" stroke-width="4" stroke-linecap="round"/></svg>`;
  return h(
    'div',
    { position: 'relative', width, height, flexShrink: 0 },
    img(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`, { position: 'absolute', left: 0, top: 0, width, height }),
    // Ambos en posición absoluta: así el número se pinta encima de la camiseta.
    h(
      'div',
      { position: 'absolute', left: 0, top: Math.round(height * 0.31), width, justifyContent: 'center', fontFamily: fonts.display, fontWeight: 800, fontSize: Math.round(size * 0.52), lineHeight: 1, color: kit.number },
      number ?? '',
    ),
  );
}
