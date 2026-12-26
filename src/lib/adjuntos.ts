// Prepara lo que se adjunta al chat: fotos (achicadas), PDF o texto. Nada se guarda: solo viaja a la IA para ese mensaje.
import type { Adjunto } from "./ia";

export const ACEPTA = "image/jpeg,image/png,image/webp,application/pdf,.txt,.csv,.md";
const MAX_PDF = 3 * 1024 * 1024;

const aBase64 = (b: Blob) => new Promise<string>((ok, mal) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(",")[1] ?? "");
  r.onerror = () => mal(new Error("No pude leer el archivo."));
  r.readAsDataURL(b);
});

async function achicar(f: File): Promise<Blob> {
  const img = await createImageBitmap(f);
  const k = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("No pude leer la imagen."))), "image/jpeg", 0.82));
}

export async function prepararAdjunto(f: File): Promise<Adjunto> {
  const nombre = f.name.slice(0, 60);
  if (/^image\/(jpeg|png|webp)$/.test(f.type)) return { nombre, tipo: "image/jpeg", datos: await aBase64(await achicar(f)) };
  if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
    if (f.size > MAX_PDF) throw new Error("El PDF pesa más de 3 MB. Mandame uno más liviano o una foto de la página.");
    return { nombre, tipo: "application/pdf", datos: await aBase64(f) };
  }
  if (/\.(txt|csv|md)$/i.test(f.name)) return { nombre, tipo: "text/plain", datos: (await f.slice(0, 20_000).text()).slice(0, 8000) };
  throw new Error("Puedo leer fotos (JPG, PNG, WebP), PDF y archivos de texto. Los ZIP y otros formatos no.");
}
