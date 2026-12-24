// Consulta a la IA (Gemini, a través de una función de Supabase). Si falla por cualquier motivo devuelve null
// y el chat sigue funcionando con su sistema de reglas.
import { supabase } from "./supabase";
import type { Ajuste } from "./ajustes";
import type { ConfigVisual } from "./types";

export interface RespuestaIA { ajustes: Ajuste[]; entendi: string[]; pregunta: string }

export async function consultarIA(texto: string, v: ConfigVisual): Promise<RespuestaIA | null> {
  try {
    const contexto = { tema: v.tema, acento: v.acento, fuente: v.fuente, botones: v.estilo_botones, radio: v.radio, separacion: v.separacion, orden: v.orden_secciones, ocultas: v.secciones_ocultas };
    const espera = new Promise<never>((_, no) => setTimeout(() => no(new Error("timeout")), 14_000));
    const { data, error } = await Promise.race([supabase.functions.invoke("interpretar-cambio", { body: { texto, contexto } }), espera]);
    if (error || !data?.ok) return null;
    return {
      ajustes: Array.isArray(data.ajustes) ? (data.ajustes as Ajuste[]) : [],
      entendi: Array.isArray(data.entendi) ? (data.entendi as string[]).filter((x) => typeof x === "string") : [],
      pregunta: typeof data.pregunta === "string" ? data.pregunta : "",
    };
  } catch {
    return null;
  }
}
