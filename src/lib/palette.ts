// Genera un diseño a partir de los colores de un logo (todo en el navegador).
import { presetVisual } from "./defaults";
import type { ConfigVisual } from "./types";

export type RGB = [number, number, number];
const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
export const toHex = ([r, g, b]: RGB) => `#${[r, g, b].map((c) => clamp(c).toString(16).padStart(2, "0")).join("")}`;
export const luminance = ([r, g, b]: RGB) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
export const saturation = ([r, g, b]: RGB) => {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
};
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const distance = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export interface Paleta {
  colores: RGB[];
  acento: RGB;
  secundario: RGB;
  /** Forma del logo: sirve para adaptarlo bien (horizontal, vertical, con o sin fondo). */
  logo?: { aspecto: number; transparente: boolean };
}

async function loadImage(file: File | Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("No pudimos leer esa imagen."));
      img.src = url;
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
}

export async function extraerPaleta(file: File | Blob): Promise<Paleta> {
  const img = await loadImage(file);
  const size = 96;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Tu navegador no permite analizar la imagen.");
  const scale = Math.min(size / img.width, size / img.height);
  ctx.drawImage(img, (size - img.width * scale) / 2, (size - img.height * scale) / 2, img.width * scale, img.height * scale);
  const { data } = ctx.getImageData(0, 0, size, size);
  const iw = Math.max(1, Math.round(img.width * scale));
  const ih = Math.max(1, Math.round(img.height * scale));
  const x0 = Math.floor((size - iw) / 2);
  const y0 = Math.floor((size - ih) / 2);
  let total = 0;
  let transp = 0;
  for (let y = y0; y < Math.min(size, y0 + ih); y++)
    for (let x = x0; x < Math.min(size, x0 + iw); x++) {
      total++;
      if ((data[(y * size + x) * 4 + 3] ?? 255) < 200) transp++;
    }
  const logo = { aspecto: img.width / img.height, transparente: total > 0 && transp / total > 0.12 };

  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] ?? 0;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    if (a < 200) continue;
    if (r > 242 && g > 242 && b > 242) continue; // fondo blanco
    if (r < 14 && g < 14 && b < 14) continue; // negro puro
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const slot = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    slot.n++;
    slot.r += r;
    slot.g += g;
    slot.b += b;
    buckets.set(key, slot);
  }
  const candidates = [...buckets.values()]
    .map((s) => ({ n: s.n, c: [s.r / s.n, s.g / s.n, s.b / s.n] as RGB }))
    .sort((x, y) => y.n * (1 + saturation(y.c) * 2) - x.n * (1 + saturation(x.c) * 2));

  const clusters: { n: number; c: RGB }[] = [];
  for (const cand of candidates) {
    const near = clusters.find((k) => distance(k.c, cand.c) < 60);
    if (near) {
      near.c = mix(near.c, cand.c, cand.n / (near.n + cand.n));
      near.n += cand.n;
    } else clusters.push({ ...cand });
  }
  const colores = clusters.slice(0, 4).map((k) => k.c);
  if (!colores.length) {
    // Logo en blanco y negro: usamos un neutro elegante
    return { colores: [[24, 24, 27]], acento: [24, 24, 27], secundario: [63, 63, 70], logo };
  }
  const acento = colores.find((c) => saturation(c) > 0.3) ?? colores[0] ?? [24, 24, 27];
  const secundario = colores.find((c) => c !== acento) ?? mix(acento, [0, 0, 0], 0.45);
  return { colores, acento, secundario, logo };
}

const contraste = (a: RGB, b: RGB) => {
  const L = (c: RGB) => { const [r, g, bl] = c.map((x) => { const n = x / 255; return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; }) as RGB; return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
  const [x, y] = [L(a), L(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};
/** Aclara u oscurece el color hasta que se lea bien sobre el fondo. */
export const legible = (c: RGB, fondo: RGB): RGB => {
  const hacia: RGB = luminance(fondo) < 0.5 ? [255, 255, 255] : [0, 0, 0];
  let out = c;
  for (let t = 0.08; contraste(out, fondo) < 4.5 && t <= 1; t += 0.08) out = mix(c, hacia, t);
  return out;
};

export function disenoDesdePaleta(p: Paleta): { plantilla: string; visual: ConfigVisual; explicacion: string[] } {
  const [r, g, b] = p.acento;
  const sat = saturation(p.acento);
  const estilo =
    sat < 0.25 ? { claro: false, fuente: "elegant", radio: 4, botones: "contorno", sep: 14, tono: "Logo neutro: diseño sobrio y elegante, con botones de contorno y esquinas rectas." }
    : r > b && g > b * 0.9 ? { claro: true, fuente: "friendly", radio: 22, botones: "sombra", sep: 14, tono: "Colores cálidos: fondo claro, formas redondeadas y botones con sombra, cercano y apetecible." }
    : b >= r && b >= g ? { claro: false, fuente: "modern", radio: 12, botones: "vidrio", sep: 12, tono: "Colores fríos: fondo profundo y botones tipo vidrio, con aire moderno." }
    : { claro: true, fuente: "modern", radio: 16, botones: "solido", sep: 16, tono: "Color con carácter: fondo claro y limpio para que el logo sea el protagonista." };
  const plantilla = estilo.claro ? "minimalista" : "oscuro";
  const base = presetVisual(plantilla);
  const fondo = estilo.claro ? mix(p.acento, [255, 255, 255], 0.93) : mix(p.acento, [10, 10, 14], 0.86);
  const acento = legible(p.acento, fondo);
  const visual: ConfigVisual = {
    ...base, plantilla,
    tema: estilo.claro ? "claro" : "oscuro",
    acento: toHex(acento),
    fuente: estilo.fuente, radio: estilo.radio, estilo_botones: estilo.botones, separacion: estilo.sep,
    fondo: estilo.claro
      ? { ...base.fondo, tipo: "color", valor: toHex(fondo) }
      : { ...base.fondo, tipo: "degradado", colores: [toHex(fondo), toHex(mix(p.secundario, [0, 0, 0], 0.9))], angulo: 165 },
    colores: { texto: "", tarjeta: "" },
    efectos: { ...base.efectos, orbita: false },
  };
  const explicacion = [
    estilo.tono,
    `Acento ${toHex(acento)}, tomado de tu logo${toHex(acento) === toHex(p.acento) ? "" : " y ajustado para que se lea bien"}.`,
    `Fondo teñido con el mismo color y ${estilo.sep}px de aire entre tarjetas.`,
  ];
  return { plantilla, visual, explicacion };
}
