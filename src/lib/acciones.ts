// Lista blanca de todo lo que el asistente puede cambiar. Cada acción se valida y se aplica sobre una copia del local:
// lo que no pasa la validación (o no cambia nada) no se informa como hecho. No existen acciones para el logo (archivo),
// el enlace (slug), el módulo ni el estado, y las reseñas no se pueden ocultar.
import { aplicarAjustes, type Ajuste } from "./ajustes";
import { AMBIENTACIONES } from "./ambientaciones";
import { SECTION_KEYS, builtinPlantillas, isYoutubeURL, neutralReviewText } from "./defaults";
import { applyVisualDesign, sectionLabels } from "./mini-utils";
import { normalizeWhatsapp } from "./whatsapp";
import type { ConfigVisual, LocalInput } from "./types";

export type AccionContenido = { t: string; k?: string; v?: string; n?: number };
export type Accion = Ajuste | AccionContenido;

export const enlace = (s: string) => { const t = s.trim(); return !t ? "" : /^https?:\/\//i.test(t) ? t : `https://${t.replace(/^\/+/, "")}`; };
export const redSocial = (s: string, base: string) => { const t = s.trim(); return !t ? "" : /^https?:\/\//i.test(t) || (t.includes(".") && /\//.test(t)) || /\.com\b/i.test(t) ? enlace(t) : `${base}${t.replace(/^@/, "")}`; };
const enlaceValido = (s: string) => { try { const u = new URL(s); return /^https?:$/.test(u.protocol) && u.hostname.includes(".") && !/\s/.test(s); } catch { return false; } };

const CAMPOS: Record<string, { nombre: string; max: number }> = {
  nombre: { nombre: "el nombre del local", max: 120 }, mensaje_bienvenida: { nombre: "la bienvenida", max: 200 },
  whatsapp: { nombre: "el WhatsApp", max: 30 }, whatsapp_msg: { nombre: "el mensaje que llega por WhatsApp", max: 200 },
  instagram: { nombre: "Instagram", max: 200 }, facebook: { nombre: "Facebook", max: 200 }, tiktok: { nombre: "TikTok", max: 200 },
  web: { nombre: "el sitio web", max: 200 }, telefono: { nombre: "el teléfono", max: 30 }, maps_url: { nombre: "la ubicación de Maps", max: 500 },
  review_url: { nombre: "el enlace de reseñas", max: 500 }, horarios: { nombre: "el texto de horarios", max: 500 }, video_url: { nombre: "el video", max: 200 },
};
export const TEXTOS: Record<string, string> = {
  whatsapp: "botón de WhatsApp", maps: "botón de ubicación", instagram: "botón de Instagram", facebook: "botón de Facebook", tiktok: "botón de TikTok",
  web: "botón de la web", tel: "botón de llamar", resena: "botón de reseñas", carta: "botón de la carta", horarios: "botón de horarios",
  contacto: "botón de contacto rápido", compartir: "botón de compartir",
};
const DISENO = ["tema", "acento", "fuente", "botones", "radio", "radioDelta", "sep", "sepDelta", "anim", "fondo", "orbita", "alineacion", "disposicion", "primero", "ultimo", "ocultar", "mostrar", "ambiente", "logoForma", "logoDelta", "compartir"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const HEX = /^#[0-9a-f]{6}$/i;
const sobreResenas = /reseñ|resen|review|estrella/i;
const limpio = (s: unknown, max: number) => String(s ?? "").replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").trim().slice(0, max);
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

const DESCRIPCION_AJUSTE = (a: Ajuste): string => {
  switch (a.t) {
    case "tema": return `Tema ${a.v}`;
    case "acento": return `Color principal ${a.v}`;
    case "fuente": return "Cambio de tipografía";
    case "botones": return `Botones estilo ${a.v}`;
    case "radio": case "radioDelta": return "Cambio en las esquinas";
    case "sep": case "sepDelta": return "Cambio en el espacio entre tarjetas";
    case "anim": return a.v === "nada" ? "Sin animaciones" : `Animaciones: ${a.v}`;
    case "fondo": return a.v === "degradado" ? "Fondo en degradado" : "Fondo de un solo color";
    case "orbita": return a.v ? "Luces animadas activadas" : "Luces animadas desactivadas";
    case "alineacion": return `Contenido ${a.v === "izquierda" ? "a la izquierda" : "centrado"}`;
    case "disposicion": return `Tarjetas en ${a.v}`;
    case "primero": return `${sectionLabels[a.v] ?? a.v}: arriba de todo`;
    case "ultimo": return `${sectionLabels[a.v] ?? a.v}: al final`;
    case "ocultar": return `Ocultar ${sectionLabels[a.v] ?? a.v}`;
    case "mostrar": return `Mostrar ${sectionLabels[a.v] ?? a.v}`;
    case "ambiente": return `Estilo más ${a.v}`;
    case "logoForma": return `Logo: forma ${a.v}`;
    case "logoDelta": return a.v > 0 ? "Logo más grande" : "Logo más chico";
    case "compartir": return a.v ? "Botón de compartir visible" : "Botón de compartir oculto";
    default: return "Cambio de diseño";
  }
};

/** Aplica una sola acción. Devuelve el local nuevo con su descripción, o un aviso si no se puede. */
function una(local: LocalInput, a: Accion): { local: LocalInput; desc?: string; aviso?: string } {
  const cv = local.config_visual;
  const conCv = (patch: Partial<ConfigVisual>) => ({ ...local, config_visual: { ...cv, ...patch } });
  const no = (aviso: string) => ({ local, aviso });
  if (DISENO.includes(a.t)) {
    const { visual, notas } = aplicarAjustes(cv, [a as Ajuste]);
    return { local: { ...local, config_visual: visual }, desc: DESCRIPCION_AJUSTE(a as Ajuste), ...(notas.length ? { aviso: notas.join(" ") } : {}) };
  }
  const c = a as AccionContenido;
  const k = String(c.k ?? ""), n = Number(c.n);
  switch (c.t) {
    case "campo": {
      const def = CAMPOS[k];
      if (!def) return no("Ese dato no se puede cambiar desde el chat.");
      let v = limpio(c.v, def.max);
      if (k === "nombre" && !v) return no("El nombre del local no puede quedar vacío.");
      if (v && k === "whatsapp") { const w = normalizeWhatsapp(v); if (!w.ok) return no("Revisá el WhatsApp: necesito el número con código de país (ej: 54 9 3544 542642)."); v = w.digits; }
      if (v && k === "telefono" && v.replace(/\D/g, "").length < 6) return no("Ese teléfono parece incompleto.");
      if (v && k === "instagram") v = redSocial(v, "https://instagram.com/");
      if (v && k === "facebook") v = redSocial(v, "https://facebook.com/");
      if (v && k === "tiktok") v = redSocial(v, "https://tiktok.com/@");
      if (v && (k === "web" || k === "maps_url" || k === "review_url" || k === "video_url")) v = enlace(v);
      if (v && ["instagram", "facebook", "tiktok", "web", "maps_url", "review_url", "video_url"].includes(k) && !enlaceValido(v)) return no(`No parece un enlace válido para ${def.nombre}.`);
      if (v && k === "video_url" && !isYoutubeURL(v)) return no("El video tiene que ser un enlace de YouTube.");
      const desc = v ? `Cambiar ${def.nombre} a «${v}»` : `Quitar ${def.nombre}`;
      return { local: k === "video_url" ? conCv({ video_url: v }) : { ...local, [k]: v }, desc };
    }
    case "texto": {
      if (!TEXTOS[k]) return no("Ese botón no tiene texto editable.");
      const v = limpio(c.v, k === "resena" ? 90 : 60);
      if (k === "resena") {
        if (v && !neutralReviewText(v)) return no("El texto del botón de reseñas tiene que ser neutro (sin premios ni pedir opiniones positivas).");
        const t = v || "Dejar una reseña en Google";
        return { local: conCv({ texto_boton_resena: t }), desc: `${TEXTOS[k]}: «${t}»` };
      }
      const textos = { ...(cv.textos ?? {}) };
      if (v) textos[k] = v; else delete textos[k];
      return { local: conCv({ textos }), desc: v ? `Texto del ${TEXTOS[k]}: «${v}»` : `Texto original en el ${TEXTOS[k]}` };
    }
    case "color": {
      const v = String(c.v ?? "").toLowerCase();
      if (v && !HEX.test(v)) return no("No pude interpretar ese color.");
      if (k === "texto" || k === "tarjeta") return { local: conCv({ colores: { ...cv.colores, [k]: v } }), desc: v ? `Color de ${k === "texto" ? "las letras" : "las tarjetas"} ${v}` : `Color original de ${k === "texto" ? "las letras" : "las tarjetas"}` };
      if (k === "fondo") return { local: conCv({ fondo: { ...cv.fondo, tipo: "color", valor: v } }), desc: v ? `Color de fondo ${v}` : "Fondo original" };
      if (k === "fondo2" && v) {
        const desde = cv.fondo.tipo === "color" && HEX.test(cv.fondo.valor) ? cv.fondo.valor : (cv.fondo.colores[0] ?? "#141419");
        return { local: conCv({ fondo: { ...cv.fondo, tipo: "degradado", valor: desde, colores: [desde, v] } }), desc: `Degradado de fondo hacia ${v}` };
      }
      return no("No pude cambiar ese color.");
    }
    case "letra": case "letraDelta": {
      if (!Number.isFinite(n)) return no("No entendí cuánto agrandar o achicar las letras.");
      const actual = Number(cv.textos?.["tamano"] ?? 1) || 1;
      const nuevo = Math.round(clamp(c.t === "letra" ? n : actual + n, 0.85, 1.25) * 100) / 100;
      if (nuevo === actual) return no(nuevo >= 1.25 ? "Las letras ya están en el tamaño máximo." : nuevo <= 0.85 ? "Las letras ya están en el tamaño mínimo." : "Las letras ya tienen ese tamaño.");
      return { local: conCv({ textos: { ...(cv.textos ?? {}), tamano: String(nuevo) } }), desc: nuevo > actual ? "Letras y botones más grandes" : "Letras y botones más chicos" };
    }
    case "logoTam": return Number.isFinite(n) ? { local: conCv({ logo: { ...cv.logo, tam: clamp(Math.round(n), 40, 180) } }), desc: "Tamaño del logo" } : no("No entendí el tamaño del logo.");
    case "logoBorde": return { local: conCv({ logo: { ...cv.logo, borde: c.v === "true" } }), desc: c.v === "true" ? "Logo con marco" : "Logo sin marco" };
    case "orden": case "ordenRedes": {
      const validos = c.t === "orden" ? SECTION_KEYS : ["instagram", "facebook", "tiktok", "web", "tel"];
      const pedidos = [...new Set(String(c.v ?? "").split(",").map((x) => x.trim()).filter((x) => validos.includes(x)))];
      if (!pedidos.length) return no("No entendí el orden.");
      const base: string[] = c.t === "orden" ? cv.orden_secciones : (cv.orden_redes ?? validos);
      const lista = [...pedidos, ...base.filter((x) => !pedidos.includes(x))];
      return { local: conCv(c.t === "orden" ? { orden_secciones: lista } : { orden_redes: lista }), desc: c.t === "orden" ? "Nuevo orden de las tarjetas" : "Nuevo orden de las redes" };
    }
    case "faqAgregar": {
      const pregunta = limpio(c.k, 150), respuesta = limpio(c.v, 500);
      if (!pregunta || !respuesta) return no("Para una pregunta frecuente necesito la pregunta y la respuesta.");
      const i = cv.faq.findIndex((f) => f.pregunta.toLowerCase() === pregunta.toLowerCase());
      if (i < 0 && cv.faq.length >= 6) return no("Ya hay 6 preguntas frecuentes (es el máximo).");
      const faq = i < 0 ? [...cv.faq, { pregunta, respuesta }] : cv.faq.map((f, j) => (j === i ? { pregunta, respuesta } : f));
      return { local: conCv({ faq, secciones_ocultas: cv.secciones_ocultas.filter((x) => x !== "faq") }), desc: `Pregunta frecuente «${pregunta}»: ${respuesta}` };
    }
    case "faqQuitar": return cv.faq[n - 1] ? { local: conCv({ faq: cv.faq.filter((_, j) => j !== n - 1) }), desc: `Quitar la pregunta «${cv.faq[n - 1]!.pregunta}»` } : no("No encontré esa pregunta frecuente.");
    case "botonAgregar": {
      const texto = limpio(c.k, 40), link = enlace(limpio(c.v, 500));
      if (!texto || !enlaceValido(link)) return no("Para un botón extra necesito el texto y un enlace válido.");
      if (local.botones_extra.some((b) => b.texto === texto && b.link === link)) return no("Ese botón ya existe.");
      if (local.botones_extra.length >= 5) return no("Ya hay 5 botones extra (es el máximo).");
      return { local: { ...local, botones_extra: [...local.botones_extra, { texto, link, icono: "link" }] }, desc: `Botón extra «${texto}» → ${link}` };
    }
    case "botonQuitar": return local.botones_extra[n - 1] ? { local: { ...local, botones_extra: local.botones_extra.filter((_, j) => j !== n - 1) }, desc: `Quitar el botón «${local.botones_extra[n - 1]!.texto}»` } : no("No encontré ese botón extra.");
    case "novedad": {
      const texto = limpio(c.v, 200), link = enlace(limpio(c.k, 500));
      if (!texto) return no("Decime qué dice la novedad.");
      if (sobreResenas.test(texto)) return no("Las novedades no pueden hablar de reseñas.");
      if (link && !enlaceValido(link)) return no("El enlace de la novedad no es válido.");
      return { local: conCv({ promo: { activo: true, texto, link, vence: "" } }), desc: `Publicar la novedad «${texto}»` };
    }
    case "novedadVence": return /^\d{4}-\d{2}-\d{2}$/.test(String(c.v)) && String(c.v) >= new Date().toLocaleDateString("en-CA") && cv.promo.texto ? { local: conCv({ promo: { ...cv.promo, vence: String(c.v) } }), desc: `La novedad vence el ${String(c.v).split("-").reverse().join("/")}` } : no("No pude poner esa fecha de vencimiento.");
    case "novedadQuitar": return { local: conCv({ promo: { ...cv.promo, activo: false } }), desc: "Quitar la novedad" };
    case "horarioDia": {
      const dia = Math.trunc(n);
      if (!(dia >= 0 && dia <= 6)) return no("No entendí qué día.");
      const v = String(c.v ?? "").trim().toLowerCase();
      const turnos = v === "cerrado" ? [] : v.split(",").map((r) => { const [desde = "", hasta = ""] = r.split("-").map((x) => x.trim()); return { desde, hasta }; });
      if (turnos.some((t) => !HORA.test(t.desde) || !HORA.test(t.hasta) || t.desde === t.hasta)) return no(`No pude leer el horario del ${DIAS[dia]}.`);
      const horarios_semana = cv.horarios_semana.map((d) => (d.dia === dia ? { dia, turnos } : d));
      return { local: conCv({ horarios_semana }), desc: `${DIAS[dia]![0]!.toUpperCase()}${DIAS[dia]!.slice(1)}: ${turnos.length ? turnos.map((t) => `${t.desde} a ${t.hasta}`).join(" y ") : "cerrado"}` };
    }
    case "cartelAbierto": return { local: conCv({ efectos: { ...cv.efectos, abierto: c.v === "true" } }), desc: c.v === "true" ? "Mostrar «Abierto ahora»" : "Quitar «Abierto ahora»" };
    case "contactoRapido": return { local: conCv({ efectos: { ...cv.efectos, contacto: c.v === "true" } }), desc: c.v === "true" ? "Mostrar contacto rápido" : "Quitar contacto rápido" };
    case "ambientacion": {
      const amb = AMBIENTACIONES.find((x) => x.id === k);
      if (!amb) return no("No tengo esa ambientación.");
      const mensaje = limpio(c.v, 80);
      if (sobreResenas.test(mensaje)) return no("El mensaje de la ambientación no puede hablar de reseñas.");
      return { local: conCv({ ambientacion: { ...cv.ambientacion, tipo: k, activa: true, mensaje, desde: "", hasta: "" } }), desc: `Activar la ambientación «${amb.nombre}»${mensaje ? `: ${mensaje}` : ""}` };
    }
    case "ambientacionQuitar": return { local: conCv({ ambientacion: { ...cv.ambientacion, activa: false } }), desc: "Apagar la ambientación" };
    case "pestana": {
      const titulo = limpio(c.v, 60);
      return { local: conCv({ marca: { ...(cv.marca ?? {}), titulo } }), desc: `Nombre de la pestaña: «${titulo || local.nombre}»` };
    }
    case "plantilla": {
      const p = builtinPlantillas.find((x) => x.id === c.v);
      if (!p) return no("No conozco ese estilo.");
      return { local: { ...local, diseno: p.id, config_visual: applyVisualDesign(cv, p.config_visual) }, desc: `Estilo «${p.nombre}»` };
    }
    default: return no("");
  }
}

/** Explica por qué un cambio válido podría no verse todavía en la página. */
function noSeVe(l: LocalInput, a: AccionContenido): string {
  if (l.modulo === 1) return "Este local es solo de reseñas (lleva directo a Google), así que este cambio no se ve en la página.";
  const falta: Record<string, [boolean, string]> = {
    whatsapp: [!l.whatsapp, "tu WhatsApp"], maps: [!l.maps_url, "la ubicación"], instagram: [!l.instagram, "Instagram"], facebook: [!l.facebook, "Facebook"],
    tiktok: [!l.tiktok, "TikTok"], web: [!l.web, "el sitio web"], tel: [!l.telefono, "el teléfono"], carta: [!l.config_visual.carta_url, "la carta en PDF"], horarios: [!l.horarios, "los horarios"],
  };
  const d = a.t === "texto" ? falta[String(a.k)] : undefined;
  if (d?.[0]) return `El texto queda guardado, pero el botón no aparece hasta que cargues ${d[1]}.`;
  const seccion: Record<string, string> = { novedad: "", whatsapp: "whatsapp", maps_url: "ubicacion", horarios: "horarios", video_url: "video" };
  const s = a.t === "campo" ? seccion[String(a.k)] : a.t === "botonAgregar" ? "extras" : undefined;
  return s && l.config_visual.secciones_ocultas.includes(s) ? `La tarjeta «${sectionLabels[s] ?? s}» está oculta. Pedime que la muestre.` : "";
}

/** El texto de horarios que ve el cliente, armado desde la semana. */
const textoSemana = (s: ConfigVisual["horarios_semana"]) => [1, 2, 3, 4, 5, 6, 0].map((n) => {
  const t = s.find((d) => d.dia === n)?.turnos ?? [];
  return `${DIAS[n]![0]!.toUpperCase()}${DIAS[n]!.slice(1)}: ${t.length ? t.map((x) => `${x.desde} a ${x.hasta}`).join(" y ") : "Cerrado"}`;
}).join("\n");

export function aplicarAcciones(local: LocalInput, acciones: Accion[]): { local: LocalInput; cambios: string[]; avisos: string[] } {
  let actual = local;
  const cambios: string[] = [];
  const avisos: string[] = [];
  for (const a of acciones.slice(0, 30)) {
    const r = una(actual, a);
    const cambio = JSON.stringify(r.local) !== JSON.stringify(actual);
    if (cambio && r.desc) cambios.push(r.desc);
    const oculto = cambio ? noSeVe(r.local, a as AccionContenido) : "";
    if (oculto) avisos.push(oculto);
    if (r.aviso) avisos.push(r.aviso);
    actual = r.local;
  }
  // Cambiar días sueltos no modifica el texto visible: se rearma cuando es seguro hacerlo.
  const semana = actual.config_visual.horarios_semana;
  if (semana !== local.config_visual.horarios_semana && !acciones.some((a) => a.t === "campo" && (a as AccionContenido).k === "horarios")) {
    // La semana viene precargada de fábrica: solo se publica si llegaron los 7 días o si el texto ya salía de ella.
    const dias = new Set(acciones.filter((a) => a.t === "horarioDia").map((a) => (a as AccionContenido).n));
    if (dias.size === 7 || local.horarios === textoSemana(local.config_visual.horarios_semana)) {
      actual = { ...actual, horarios: textoSemana(semana) };
      cambios.push("Actualizar el texto de horarios que se ve en la página");
    } else avisos.push("El texto de horarios que se ve no cambió. Decime el horario completo de la semana y lo actualizo.");
  }
  return { local: actual, cambios: [...new Set(cambios)], avisos: [...new Set(avisos)] };
}
