// Marco común de todas las piezas, estilo transmisión: estadio de fondo, cabecera con el
// bloque de la marca y la barra del título, cuerpo y pie legal.

import { withAlpha } from '../color.ts';
import { h, img, line, type Child, type VNode } from '../h.ts';
import { fitSize } from '../text-fit.ts';
import { fonts, palette, surface, type, type Format } from '../tokens.ts';
import { stadiumBackground } from './stadium.ts';
import { pickLogoVariant, type LogoSet } from './team.ts';

export interface BrandInfo {
  name: string;
  handle: string;
  disclaimer: string;
  /** Logo de la marca (va en el bloque de la cabecera de cada pieza). */
  logo?: LogoSet;
}

export interface FrameProps {
  format: Format;
  brand: BrandInfo;
  /** "SERIE A ECUADOR 2026" */
  competition: string;
  /** Texto pequeño sobre el título: "FASE FINAL · FECHA 5" */
  kicker: string;
  title: string;
  /** Parte del título que se pinta con el acento. */
  titleAccent?: string;
  body: Child | Child[];
}

export function wordmark(brand: BrandInfo, size = 34): VNode {
  // "DATAZO EC" → "DATAZO" en papel + "EC" en un bloque del color de acento, como un dígito de marcador.
  const [first, ...rest] = brand.name.toUpperCase().split(' ');
  const tail = rest.join(' ');
  return h(
    'div',
    { alignItems: 'center', gap: 10, fontFamily: fonts.display, fontWeight: 800, fontSize: size, letterSpacing: 1, color: palette.paper },
    h('div', {}, first ?? ''),
    tail ? h('div', { backgroundColor: palette.accent, color: palette.onAccent, padding: '0 10px', borderRadius: 6, lineHeight: 1.15 }, tail) : null,
  );
}

/** Medidas del marco "tablero" por formato: cabecera, línea del kicker y pie. */
function frameMetrics(format: Format) {
  const compact = format.height <= 1080;
  return compact
    ? { padTop: 32, padBottom: 28, header: 124, bar: 100, tag: 318, kickerGap: 18, kicker: 30, bodyGap: 16, footerGap: 14, footer: 52 }
    : { padTop: 40, padBottom: 32, header: 150, bar: 120, tag: 372, kickerGap: 22, kicker: 34, bodyGap: 20, footerGap: 18, footer: 58 };
}

/** Alto disponible para el cuerpo dentro del marco. */
export function frameBodyHeight(format: Format): number {
  const m = frameMetrics(format);
  return format.height - m.padTop - m.header - m.kickerGap - m.kicker - m.bodyGap - m.footerGap - m.footer - m.padBottom;
}

export function frame(p: FrameProps): VNode {
  const { format } = p;
  const m = frameMetrics(format);
  const width = format.width - 2 * format.margin;
  return h(
    'div',
    {
      width: format.width,
      height: format.height,
      flexDirection: 'column',
      backgroundColor: palette.ink,
      backgroundImage: `url(${stadiumBackground(format.width, format.height, palette.stadium)})`,
      backgroundSize: `${format.width}px ${format.height}px`,
      color: palette.paper,
      fontFamily: fonts.text,
      padding: `${m.padTop}px ${format.margin}px ${m.padBottom}px`,
    },
    header(p, m, width),
    h(
      'div',
      { alignItems: 'center', gap: 18, height: m.kicker, marginTop: m.kickerGap },
      line(p.kicker.toUpperCase(), { fontFamily: fonts.display, fontWeight: 700, fontSize: m.kicker - 6, letterSpacing: 3, color: palette.accent, maxWidth: width - 120 }),
      h('div', { flexGrow: 1, height: 3, backgroundColor: withAlpha(palette.accent, 0.45) }),
    ),
    h('div', { flexDirection: 'column', flexGrow: 1, overflow: 'hidden', marginTop: m.bodyGap }, p.body),
    footer(p.brand, m.footer, m.footerGap),
  );
}

/** Cabecera: bloque de la marca (logo + nombre + competición) y barra con el título. */
function header(p: FrameProps, m: ReturnType<typeof frameMetrics>, width: number): VNode {
  const logoSize = m.header - 28;
  const name = p.brand.name.toUpperCase();
  const tag = h(
    'div',
    { width: m.tag, height: m.header, alignItems: 'center', gap: 16, padding: '0 22px 0 14px', backgroundColor: palette.accent, color: palette.onAccent },
    p.brand.logo ? img(pickLogoVariant(p.brand.logo, logoSize), { width: logoSize, height: logoSize }) : null,
    h(
      'div',
      { flexDirection: 'column', justifyContent: 'center' },
      line(name, { fontFamily: fonts.display, fontWeight: 800, fontSize: fitSize(name, m.tag - logoSize - 60, Math.round(m.header * 0.34), 28, 'display'), lineHeight: 1, letterSpacing: 0.5 }),
      line(p.competition.toUpperCase(), { fontFamily: fonts.display, fontWeight: 700, fontSize: Math.round(m.header * 0.13), letterSpacing: 1.5, marginTop: 6, opacity: 0.8 }),
    ),
  );
  const barWidth = width - m.tag;
  const titleSize = fitSize(p.title, barWidth - 64, Math.round(m.bar * 0.88), 44, 'display');
  const bar = h(
    'div',
    { width: barWidth, height: m.bar, alignItems: 'center', justifyContent: 'center', padding: '0 32px', backgroundColor: surface.bar, borderTop: `3px solid ${withAlpha(palette.accent, 0.9)}` },
    title(p.title, p.titleAccent, titleSize),
  );
  return h('div', { width, height: m.header, alignItems: 'center' }, tag, bar);
}

function title(text: string, accent: string | undefined, size: number): VNode {
  const upper = text.toUpperCase();
  const acc = accent?.toUpperCase();
  const style = { fontFamily: fonts.display, fontWeight: 800, fontSize: size, lineHeight: 1, letterSpacing: 0.5, color: palette.paper };
  if (!acc || !upper.includes(acc)) return line(upper, style);
  const at = upper.lastIndexOf(acc);
  const before = upper.slice(0, at);
  const after = upper.slice(at + acc.length);
  return h(
    'div',
    { ...style, whiteSpace: 'nowrap' },
    before ? h('div', { marginRight: before.endsWith(' ') ? 18 : 0 }, before.trimEnd()) : null,
    h('div', { color: palette.accent }, acc),
    after ? h('div', { marginLeft: after.startsWith(' ') ? 18 : 0 }, after.trimStart()) : null,
  );
}

function footer(brand: BrandInfo, height: number, gap: number): VNode {
  return h(
    'div',
    {
      height,
      marginTop: gap,
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '0 24px',
      backgroundColor: surface.strip,
      borderLeft: `6px solid ${palette.accent}`,
      fontSize: type.micro,
      color: palette.muted,
    },
    line(brand.disclaimer, { maxWidth: 620 }),
    line(brand.handle, { fontFamily: fonts.display, fontWeight: 800, fontSize: Math.round(height * 0.5), letterSpacing: 1, color: palette.paper }),
  );
}
