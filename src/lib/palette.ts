// Genera un diseño a partir de los colores de un logo (todo en el navegador).
import { presetVisual } from "./defaults";
import type { ConfigVisual } from "./types";

type RGB = [number, number, number];
const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
const toHex = ([r, g, b]: RGB) => `#${[r, g, b].map((c) => clamp(c).toString(16).padStart(2, "0")).join("")}`;
const luminance = ([r, g, b]: RGB) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
const saturation = ([r, g, b]: RGB) => {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const distance = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export interface Paleta {
  colores: RGB[];
  acento: RGB;
  secundario: RGB;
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
    return { colores: [[24, 24, 27]], acento: [24, 24, 27], secundario: [63, 63, 70] };
  }
  const acento = colores.find((c) => saturation(c) > 0.3) ?? colores[0] ?? [24, 24, 27];
  const secundario = colores.find((c) => c !== acento) ?? mix(acento, [0, 0, 0], 0.45);
  return { colores, acento, secundario };
}

export function disenoDesdePaleta(p: Paleta): { plantilla: string; visual: ConfigVisual } {
  const claro = luminance(p.acento) < 0.55;
  const plantilla = claro ? "minimalista" : "oscuro";
  const base = presetVisual(plantilla);
  const acento = toHex(p.acento);
  const visual: ConfigVisual = {
    ...base,
    plantilla,
    tema: claro ? "claro" : "oscuro",
    acento,
    fuente: "modern",
    radio: 14,
    estilo_botones: "solido",
    fondo: claro
      ? { ...base.fondo, tipo: "color", valor: toHex(mix(p.acento, [255, 255, 255], 0.92)) }
      : {
          ...base.fondo,
          tipo: "degradado",
          colores: [toHex(mix(p.acento, [0, 0, 0], 0.82)), toHex(mix(p.secundario, [0, 0, 0], 0.88))],
          angulo: 160,
        },
    colores: { texto: "", tarjeta: "" },
    efectos: { ...base.efectos, orbita: true },
  };
  return { plantilla, visual };
}
