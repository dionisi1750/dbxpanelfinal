// Reglas y valores por defecto del dominio. Sin red ni estado: se pueden probar solas.
import type { ConfigVisual, LocalInput, Plantilla, QRInput } from "./types";
import { normalizeWhatsapp } from "./whatsapp";

export const RESERVED_SLUGS = ["admin", "login", "api", "assets", "static", "q", "qr", "activar", "recuperar"];
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export const SECTION_KEYS = ["resena", "redes", "whatsapp", "turnos", "ubicacion", "horarios", "galeria", "video", "faq", "extras"];

export function defaultVisual(): ConfigVisual {
  return {
    acento: "#345343",
    tema: "claro",
    estilo_botones: "solido",
    plantilla: "minimalista",
    fondo: { tipo: "color", valor: "", colores: ["#141419", "#263747"], angulo: 135, overlay: 35, blur: 0 },
    colores: { texto: "", tarjeta: "" },
    fuente: "space",
    radio: 8,
    ancho: 420,
    alineacion: "centrado",
    disposicion: "lista",
    orden_secciones: [...SECTION_KEYS],
    secciones_ocultas: [],
    efectos: { entrada: true, microinteracciones: true, haptica: false, orbita: false, abierto: false, contacto: true, compartir: true },
    galeria_fotos: [],
    video_url: "",
    carta_url: "",
    faq: [],
    promo: { activo: false, texto: "", link: "", vence: "" },
    horarios_semana: Array.from({ length: 7 }, (_, dia) => ({
      dia,
      turnos: dia === 0 ? [] : [{ desde: "09:00", hasta: "18:00" }],
    })),
    texto_boton_resena: "Dejar una reseña en Google",
    logo: { forma: "diseno", tam: 72, borde: true },
    ambientacion: { tipo: "", activa: false, mensaje: "", desde: "", hasta: "" },
  };
}

export function emptyLocal(): LocalInput {
  return {
    nombre: "",
    slug: "",
    modulo: 2,
    logo_url: "",
    review_url: "",
    place_id: "",
    instagram: "",
    whatsapp: "",
    whatsapp_msg: "¡Hola! Quiero hacer una consulta.",
    facebook: "",
    tiktok: "",
    web: "",
    telefono: "",
    maps_url: "",
    horarios: "",
    mensaje_bienvenida: "¿Cómo la pasaste en {local}?",
    botones_extra: [],
    diseno: "minimalista",
    config_visual: defaultVisual(),
    activo: true,
  };
}

export function emptyQR(): QRInput {
  return {
    nombre: "",
    slug: "",
    tipo: "url",
    destino_url: "",
    local_id: "",
    activo: true,
    estilo: { color: "#18181b", fondo: "#ffffff", modulos: "square", esquinas: "square", logo_url: "", marco_texto: "Escaneame" },
  };
}

/** Texto del botón de reseña: neutro, sin premios ni pedidos de valoración positiva (política de Google). */
export function neutralReviewText(text: string) {
  return (
    Boolean(text.trim()) &&
    text.length <= 90 &&
    !/premio|descuento|regalo|sorteo|5\s*estrella|cinco\s*estrella|positiv|excelente|nos\s+encant|te\s+gust|satisfech|beneficio|recompensa|gan[aá]|gratis/i.test(text)
  );
}

export function isYoutubeURL(link: string) {
  try {
    const url = new URL(link);
    return (
      ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"].includes(url.hostname) &&
      /^https?:$/.test(url.protocol)
    );
  } catch {
    return false;
  }
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Valida un local antes de guardarlo. La unicidad del slug la verifica la base de datos. */
export function validateLocal(data: LocalInput) {
  if (!data.nombre.trim()) throw new Error("Ingresá el nombre del local.");
  if (!SLUG_PATTERN.test(data.slug))
    throw new Error("El enlace solo admite letras minúsculas, números y guiones.");
  if (data.slug.length < 2) throw new Error("El enlace debe tener al menos 2 caracteres.");
  if (RESERVED_SLUGS.includes(data.slug)) throw new Error("Ese enlace ya está en uso.");
  if (data.config_visual.galeria_fotos.length > 8) throw new Error("Podés subir hasta 8 fotos.");
  if (data.config_visual.faq.length > 6) throw new Error("Podés agregar hasta 6 preguntas frecuentes.");
  if (!neutralReviewText(data.config_visual.texto_boton_resena))
    throw new Error("El texto de la reseña debe ser neutro, sin premios ni valoraciones positivas.");
  if (data.config_visual.promo.activo && /reseñ|resen|review|estrella/i.test(data.config_visual.promo.texto))
    throw new Error("Las novedades no pueden relacionarse con reseñas.");
  for (const day of data.config_visual.horarios_semana)
    for (const shift of day.turnos)
      if (!TIME.test(shift.desde) || !TIME.test(shift.hasta) || shift.desde === shift.hasta)
        throw new Error("Revisá los turnos de tus horarios semanales.");
  if (data.config_visual.video_url && !isYoutubeURL(data.config_visual.video_url))
    throw new Error("Ingresá un enlace válido de YouTube.");
  if (data.botones_extra.length > 5) throw new Error("Podés agregar hasta 5 botones extra.");
  if (data.whatsapp.trim() && !normalizeWhatsapp(data.whatsapp).ok)
    throw new Error("Revisá el WhatsApp: escribilo con código de país, por ejemplo 54 9 3544 542642.");
  if (/reseñ|resen|review|estrella/i.test(data.config_visual.ambientacion.mensaje))
    throw new Error("El mensaje de la ambientación no puede hablar de reseñas.");
  if (data.modulo === 1 && !data.review_url && !data.place_id)
    throw new Error("Agregá un enlace de Google Reseñas o un Place ID.");
  const links = [
    data.review_url,
    data.instagram,
    data.facebook,
    data.tiktok,
    data.web,
    data.maps_url,
    data.config_visual.promo.link,
    data.config_visual.carta_url,
    ...data.botones_extra.map((b) => b.link),
  ];
  for (const link of links)
    if (link && !/^https?:\/\//i.test(link))
      throw new Error("Los enlaces deben comenzar con https:// o http://.");
}

export function validateQR(data: QRInput) {
  if (!data.nombre.trim()) throw new Error("Ingresá el nombre del QR.");
  if (!SLUG_PATTERN.test(data.slug) || data.slug.length < 2)
    throw new Error("Elegí un slug único con letras, números y guiones.");
  if (data.tipo === "url") {
    try {
      const url = new URL(data.destino_url);
      if (!["http:", "https:"].includes(url.protocol)) throw new Error();
    } catch {
      throw new Error("El destino debe ser una URL http o https válida.");
    }
  }
  if (data.tipo === "local" && !data.local_id) throw new Error("Seleccioná un local activo.");
  if (data.estilo.color.toLowerCase() === data.estilo.fondo.toLowerCase())
    throw new Error("El QR y el fondo deben tener colores diferentes.");
}

export function presetVisual(id: string): ConfigVisual {
  const v = defaultVisual();
  const dark = ["oscuro", "neon", "barberia", "tech", "glass", "aurora"].includes(id);
  const accents: Record<string, string> = {
    minimalista: "#345343", oscuro: "#d2b889", neon: "#76eeae", gastronomia: "#863b30",
    barberia: "#d2b889", ropa: "#242424", tech: "#529cde", clasico: "#242424",
    glass: "#b8cce8", pastel: "#734955", aurora: "#9ddccc", brutalista: "#242424",
  };
  const fuentes: Record<string, string> = {
    gastronomia: "editorial", clasico: "elegant", barberia: "heritage", ropa: "fashion",
    tech: "mono", glass: "modern", pastel: "friendly", aurora: "modern", brutalista: "mono",
  };
  const flat = ["ropa", "tech", "brutalista"].includes(id);
  return {
    ...v,
    plantilla: id,
    acento: accents[id] ?? v.acento,
    tema: dark ? "oscuro" : "claro",
    fuente: fuentes[id] ?? "space",
    alineacion: flat ? "izquierda" : "centrado",
    disposicion: ["ropa", "pastel", "brutalista"].includes(id) ? "grilla" : "lista",
    radio: flat ? 0 : id === "pastel" ? 24 : id === "glass" ? 18 : 8,
    estilo_botones: id === "glass" ? "vidrio" : id === "neon" ? "neon" : id === "brutalista" ? "3d" : "solido",
    efectos: { ...v.efectos, orbita: ["glass", "aurora"].includes(id) },
  };
}

export const builtinPlantillas: Plantilla[] = (
  [
    ["minimalista", "Minimalista claro", "General"],
    ["oscuro", "Oscuro elegante", "General"],
    ["neon", "Neón", "Entretenimiento"],
    ["gastronomia", "Cálido gastronomía", "Gastronomía"],
    ["barberia", "Barbería", "Belleza"],
    ["ropa", "Tienda de ropa", "Moda"],
    ["tech", "Tech", "Tecnología"],
    ["clasico", "Clásico", "General"],
    ["glass", "Glassmorphism", "General"],
    ["pastel", "Pastel", "Belleza"],
    ["aurora", "Aurora", "Entretenimiento"],
    ["brutalista", "Brutalista", "Moda"],
  ] as const
).map(([id, nombre, rubro]) => ({ id, nombre, rubro, sistema: true, config_visual: presetVisual(id) }));
