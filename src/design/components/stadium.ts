// Fondo de estadio de noche, dibujado a mano en SVG: gradas con público, reflectores y la
// cancha en perspectiva. Se rasteriza una sola vez por tamaño (JPEG) y se reutiliza como
// imagen de fondo de todas las piezas. Es determinista: la misma semilla da el mismo dibujo.

import { Resvg } from '@resvg/resvg-js';
import jpeg from 'jpeg-js';

const cache = new Map<string, string>();

/** Imagen de fondo (data URI JPEG) para un lienzo de `width` x `height`. */
export function stadiumBackground(width: number, height: number, glow: string): string {
  const key = `${width}x${height}:${glow}`;
  let uri = cache.get(key);
  if (!uri) {
    const svg = stadiumSvg(width, height, glow);
    const image = new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { loadSystemFonts: false } }).render();
    const encoded = jpeg.encode({ data: Buffer.from(image.pixels), width: image.width, height: image.height }, 88);
    uri = `data:image/jpeg;base64,${Buffer.from(encoded.data).toString('base64')}`;
    cache.set(key, uri);
  }
  return uri;
}

/** Generador pseudoaleatorio con semilla (mulberry32): el público sale igual en cada render. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function stadiumSvg(w: number, h: number, glow: string): string {
  const rand = random(20261205);
  const cx = w / 2;
  // El cuenco del estadio: elipse exterior (gradas) e interior (borde de la cancha).
  const bowlY = h * 0.86;
  const outer = { rx: w * 1.12, ry: h * 0.76 };
  const inner = { rx: w * 0.66, ry: h * 0.3 };

  // Público: puntos de colores repartidos entre las dos elipses, más densos y grandes cerca.
  const fanColors = ['#d8dee9', '#f2f4f8', '#c0392b', '#e74c3c', '#2d6cdf', '#1f4fa8', '#f1c40f', '#e67e22', '#16a085', '#9b59b6', '#34495e'];
  const fans: string[] = [];
  for (let i = 0; i < 17000; i++) {
    const angle = Math.PI + rand() * Math.PI; // solo la mitad de arriba del cuenco
    const t = Math.sqrt(rand());
    const rx = inner.rx + (outer.rx - inner.rx) * t;
    const ry = inner.ry + (outer.ry - inner.ry) * t;
    const x = cx + Math.cos(angle) * rx;
    const y = bowlY + Math.sin(angle) * ry;
    if (x < -8 || x > w + 8 || y < h * 0.1) continue;
    const depth = (y - h * 0.1) / (bowlY - h * 0.1);
    const size = 1.6 + depth * 2.8 + rand() * 1;
    const color = fanColors[Math.floor(rand() * fanColors.length)]!;
    fans.push(`<rect x="${r1(x)}" y="${r1(y)}" width="${r1(size)}" height="${r1(size * 1.25)}" rx="${r1(size / 2)}" fill="${color}" opacity="${r1(0.35 + rand() * 0.5)}"/>`);
  }

  // Filas de asientos: elipses concéntricas punteadas entre la grada y la cancha.
  const rows: string[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const rx = inner.rx + (outer.rx - inner.rx) * t;
    const ry = inner.ry + (outer.ry - inner.ry) * t;
    const tier = i === 6 || i === 12;
    rows.push(
      `<ellipse cx="${cx}" cy="${r1(bowlY)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="none" stroke="${tier ? '#9fc7ff' : '#ffffff'}" stroke-opacity="${tier ? 0.22 : 0.05}" stroke-width="${tier ? 5 : 2}"/>`,
    );
  }


  // Techo: borde superior del cuenco con una fila de luces.
  const roofLights: string[] = [];
  for (let i = 0; i <= 60; i++) {
    const angle = Math.PI + (i / 60) * Math.PI;
    const x = cx + Math.cos(angle) * outer.rx;
    const y = bowlY + Math.sin(angle) * outer.ry;
    if (x < 0 || x > w) continue;
    roofLights.push(`<circle cx="${r1(x)}" cy="${r1(y)}" r="2.4" fill="#e8f5ff" opacity="0.8"/>`);
  }
  const roof = `<ellipse cx="${cx}" cy="${r1(bowlY)}" rx="${r1(outer.rx)}" ry="${r1(outer.ry)}" fill="none" stroke="#020812" stroke-width="26"/>${roofLights.join('')}`;

  // Cancha en perspectiva: (u, v) en 0..1 → píxeles. u a lo largo, v de la banda lejana a la cercana.
  const top = h * 0.645;
  const bottom = h * 1.04;
  const farHalf = w * 0.3;
  const nearHalf = w * 0.62;
  const pv = (v: number) => Math.pow(v, 1.18);
  const P = (u: number, v: number): [number, number] => {
    const k = pv(v);
    const half = farHalf + (nearHalf - farHalf) * k;
    return [cx - half + 2 * half * u, top + (bottom - top) * k];
  };
  const pts = (list: [number, number][]) => list.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ');
  const quad = (u0: number, v0: number, u1: number, v1: number) => pts([P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)]);

  const stripes: string[] = [];
  const bands = 14;
  for (let i = 0; i < bands; i++) {
    stripes.push(`<polygon points="${quad(i / bands, 0, (i + 1) / bands, 1)}" fill="${i % 2 ? '#0d4637' : '#0f5040'}"/>`);
  }
  // Líneas (medidas reales de 105 x 68 m convertidas a la escala de la cancha).
  const U = (m: number) => m / 105;
  const V = (m: number) => m / 68;
  const chalk = 'fill="none" stroke="#e9f3ff" stroke-opacity="0.5" stroke-width="3" stroke-linejoin="round"';
  const lines: string[] = [
    `<polygon points="${quad(0, 0, 1, 1)}" ${chalk}/>`,
    `<polyline points="${pts([P(0.5, 0), P(0.5, 1)])}" ${chalk}/>`,
  ];
  for (const side of [0, 1]) {
    const box = (depth: number, wide: number) => {
      const u0 = side === 0 ? 0 : 1 - U(depth);
      const u1 = side === 0 ? U(depth) : 1;
      const v0 = 0.5 - V(wide) / 2;
      const v1 = 0.5 + V(wide) / 2;
      return `<polygon points="${quad(u0, v0, u1, v1)}" ${chalk}/>`;
    };
    lines.push(box(16.5, 40.3), box(5.5, 18.3));
  }
  const circle: [number, number][] = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    circle.push(P(0.5 + Math.cos(a) * U(9.15), 0.5 + Math.sin(a) * V(9.15)));
  }
  lines.push(`<polygon points="${pts(circle)}" ${chalk}/>`);

  // Reflectores: bancos de luces en las esquinas de arriba.
  const lamps: string[] = [];
  for (const [lx, flip] of [[w * 0.06, 1], [w * 0.94, -1]] as const) {
    const ly = h * 0.07;
    lamps.push(`<line x1="${r1(lx)}" y1="${r1(ly + 40)}" x2="${r1(lx + flip * 30)}" y2="${r1(h * 0.42)}" stroke="#0b1a30" stroke-width="10"/>`);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 5; c++) {
        lamps.push(`<rect x="${r1(lx - 62 + c * 25)}" y="${r1(ly - 12 + r * 18)}" width="20" height="13" rx="3" fill="#f4fbff" opacity="0.95"/>`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#020812"/>
    <stop offset="0.4" stop-color="#071a36"/>
    <stop offset="1" stop-color="#04101f"/>
  </linearGradient>
  <radialGradient id="flood" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#dff1ff" stop-opacity="0.75"/>
    <stop offset="0.25" stop-color="${glow}" stop-opacity="0.35"/>
    <stop offset="1" stop-color="${glow}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="haze" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="${glow}" stop-opacity="0.32"/>
    <stop offset="1" stop-color="${glow}" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="standShade" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#020812" stop-opacity="0.55"/>
    <stop offset="0.35" stop-color="#020812" stop-opacity="0.12"/>
    <stop offset="1" stop-color="#020812" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="pitchLight" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#bfe6ff" stop-opacity="0.18"/>
    <stop offset="1" stop-color="#bfe6ff" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="veil" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#030a16" stop-opacity="0.25"/>
    <stop offset="0.5" stop-color="#030a16" stop-opacity="0.45"/>
    <stop offset="1" stop-color="#030a16" stop-opacity="0.62"/>
  </linearGradient>
  <radialGradient id="vignette" cx="0.5" cy="0.45" r="0.75">
    <stop offset="0.55" stop-color="#000000" stop-opacity="0"/>
    <stop offset="1" stop-color="#000000" stop-opacity="0.55"/>
  </radialGradient>
</defs>
<rect width="${w}" height="${h}" fill="url(#sky)"/>
<ellipse cx="${cx}" cy="${r1(bowlY)}" rx="${r1(outer.rx)}" ry="${r1(outer.ry)}" fill="#0a1d38"/>
${fans.join('')}
${rows.join('')}
<rect width="${w}" height="${r1(bowlY)}" fill="url(#standShade)"/>
${roof}
<ellipse cx="${cx}" cy="${r1(bowlY)}" rx="${r1(inner.rx)}" ry="${r1(inner.ry)}" fill="#08281f"/>
${stripes.join('')}
<polygon points="${quad(0, 0, 1, 1)}" fill="url(#pitchLight)"/>
${lines.join('')}
<ellipse cx="${cx}" cy="${r1(h * 0.18)}" rx="${r1(w * 0.75)}" ry="${r1(h * 0.22)}" fill="url(#haze)"/>
${lamps.join('')}
<ellipse cx="${r1(w * 0.06)}" cy="${r1(h * 0.08)}" rx="${r1(w * 0.5)}" ry="${r1(w * 0.42)}" fill="url(#flood)"/>
<ellipse cx="${r1(w * 0.94)}" cy="${r1(h * 0.08)}" rx="${r1(w * 0.5)}" ry="${r1(w * 0.42)}" fill="url(#flood)"/>
<rect width="${w}" height="${h}" fill="url(#veil)"/>
<rect width="${w}" height="${h}" fill="url(#vignette)"/>
</svg>`;
}
