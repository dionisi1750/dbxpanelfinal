// Consulta a la IA (Gemini, a través de una función de Supabase). Si falla por cualquier motivo devuelve null
// y el chat sigue funcionando con su sistema de reglas. La función oculta teléfonos, mails y enlaces antes de enviarlos a Google.
import { supabase } from "./supabase";
import type { Accion } from "./acciones";
import type { LocalInput } from "./types";

export interface Turno { rol: "yo" | "ia"; texto: string }
export interface RespuestaIA { respuesta: string; acciones: Accion[]; sugerencias: string[] }
export interface Adjunto { nombre: string; tipo: string; datos: string }
export interface Visitas { total: number; ultimos30: number }

/** Resumen para la IA: del contacto solo viaja si está cargado o no, nunca el dato. */
export function resumen(l: LocalInput, visitas?: Visitas) {
  const v = l.config_visual;
  const datos = ["whatsapp", "telefono", "instagram", "facebook", "tiktok", "web", "maps_url", "review_url", "horarios"] as const;
  return {
    nombre: l.nombre, bienvenida: l.mensaje_bienvenida, estilo: l.diseno,
    diseno: { tema: v.tema, acento: v.acento, fuente: v.fuente, botones: v.estilo_botones, radio: v.radio, separacion: v.separacion ?? 12, fondo: v.fondo.tipo, alineacion: v.alineacion, disposicion: v.disposicion, logo: v.logo },
    orden: v.orden_secciones, ocultas: v.secciones_ocultas,
    textos: { ...v.textos, resena: v.texto_boton_resena },
    cargado: { ...Object.fromEntries(datos.map((k) => [k, Boolean(l[k])])), logo: Boolean(l.logo_url), carta: Boolean(v.carta_url), fotos: v.galeria_fotos.length, video: Boolean(v.video_url) },
    faq: v.faq.map((f, i) => `${i + 1}. ${f.pregunta}`), botones_extra: l.botones_extra.map((b, i) => `${i + 1}. ${b.texto}`),
    novedad: v.promo.activo ? v.promo.texto : "", ambientacion: v.ambientacion.activa ? v.ambientacion.tipo : "",
    ...(visitas ? { visitas } : {}),
  };
}

export async function consultarIA(texto: string, local: LocalInput, historial: Turno[], visitas?: Visitas, vendedor = false, adjunto?: Adjunto): Promise<RespuestaIA | null> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  try {
    const espera = new Promise<never>((_, no) => { reloj = setTimeout(() => no(new Error("timeout")), adjunto ? 65_000 : 40_000); });
    const body = { texto, historial: historial.slice(-12), contexto: resumen(local, visitas), ...(vendedor ? { modo: "vendedor" } : {}), ...(adjunto ? { adjunto: { tipo: adjunto.tipo, datos: adjunto.datos } } : {}) };
    const { data, error } = await Promise.race([supabase.functions.invoke("interpretar-cambio", { body }), espera]);
    // Si la función todavía es la vieja, no vio el archivo: mejor no inventar.
    if (error || !data?.ok || (adjunto && !data.adjunto)) return null;
    const lista: unknown = data.acciones ?? data.ajustes;
    const acciones = Array.isArray(lista) ? (lista as Accion[]) : [];
    const respuesta = String(data.respuesta || data.pregunta || (Array.isArray(data.entendi) ? data.entendi.join(" ") : "") || "");
    if (!respuesta && !acciones.length) return null;
    return { respuesta, acciones, sugerencias: Array.isArray(data.sugerencias) ? data.sugerencias.filter((x: unknown) => typeof x === "string").slice(0, 3) : [] };
  } catch {
    return null;
  } finally {
    clearTimeout(reloj);
  }
}
