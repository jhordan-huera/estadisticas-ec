// Sistema de diseño de Datazo EC: paleta, tipografía, espaciado, rejilla y formatos.
// Dirección visual "tablero": estadio de noche al fondo, barras azul marino y recuadros
// de marcador en el color de acento, como los gráficos de una transmisión.

export interface Palette {
  /** Fondo de la pieza (debajo de la ilustración del estadio). */
  ink: string;
  /** Barras y tarjetas, translúcidas sobre el estadio. */
  inkRaised: string;
  /** Pistas de barras, chips y celdas resaltadas. */
  inkHigh: string;
  line: string;
  /** Texto principal. */
  paper: string;
  muted: string;
  faint: string;
  accent: string;
  /** Texto sobre el acento. */
  onAccent: string;
  /** Brillo de los reflectores: brillos y detalles, no texto. */
  stadium: string;
  win: string;
  draw: string;
  loss: string;
  red: string;
  yellow: string;
  neutralTeam: string;
}

export const palette: Palette = {
  ink: '#05101f',
  inkRaised: 'rgba(7, 19, 40, 0.9)',
  inkHigh: 'rgba(255, 255, 255, 0.1)',
  line: 'rgba(255, 255, 255, 0.14)',
  paper: '#ffffff',
  muted: '#a9bcd4',
  faint: '#7189a8',
  accent: '#2d9cff',
  onAccent: '#04101f',
  stadium: '#0a97f7',
  win: '#2fbf62',
  draw: '#94a3b8',
  loss: '#f0524f',
  red: '#ef3b3f',
  yellow: '#f5c518',
  neutralTeam: '#3a4655',
};

/**
 * Colores de acento disponibles (marca.acento en la configuración):
 * "azul" sale del anillo del logo; "lima" se acerca al estilo de las transmisiones
 * sin copiar el amarillo de ninguna marca.
 */
export const accents = {
  azul: { accent: '#2d9cff', onAccent: '#04101f' },
  lima: { accent: '#b4f03a', onAccent: '#06101f' },
} as const;

export type AccentName = keyof typeof accents;

export function isAccentName(value: string): value is AccentName {
  return Object.hasOwn(accents, value);
}

/** Cambia el acento de todas las piezas (se aplica una vez al arrancar). */
export function applyAccent(name: AccentName): void {
  Object.assign(palette, accents[name]);
}

/**
 * Superficies del tablero: barras casi opacas para que el público del fondo no se cuele
 * entre los números. "alt" es la fila alterna de tablas y listas.
 */
export const surface = {
  bar: 'rgba(6, 16, 34, 0.92)',
  alt: 'rgba(14, 31, 60, 0.92)',
  strip: 'rgba(3, 10, 22, 0.86)',
} as const;

/** Velo del color dado sobre una superficie (para resaltar una fila sin volverla transparente). */
export function tinted(color: string, alpha: number): string {
  const n = Number.parseInt(color.replace('#', ''), 16);
  const rgba = `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  return `linear-gradient(0deg, ${rgba}, ${rgba})`;
}

export const fonts = {
  display: 'Barlow Condensed',
  text: 'Barlow',
} as const;

/** Escala tipográfica (px) pensada para lectura en móvil a 1080 de ancho. */
export const type = {
  hero: 168,
  title: 92,
  headline: 56,
  big: 44,
  body: 30,
  small: 24,
  micro: 20,
} as const;

/** Espaciado en múltiplos de 8. */
export const space = (n: number) => n * 8;

export const radius = { sm: 10, md: 16, lg: 24 } as const;

export interface Format {
  id: 'vertical' | 'cuadrado';
  width: number;
  height: number;
  margin: number;
}

export const formats: Record<Format['id'], Format> = {
  vertical: { id: 'vertical', width: 1080, height: 1350, margin: 64 },
  cuadrado: { id: 'cuadrado', width: 1080, height: 1080, margin: 56 },
};

/** Rejilla de 12 columnas: ancho de n columnas (con sus medianiles) dentro de los márgenes. */
export function columns(format: Format, n: number, gutter = 24): number {
  const col = (format.width - 2 * format.margin - 11 * gutter) / 12;
  return Math.round(n * col + (n - 1) * gutter);
}
