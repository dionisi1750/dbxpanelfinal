// Decide qué responder a un mensaje: primero Gemini; si no está disponible, las reglas locales (sin mostrar errores).
import type { Accion } from "./acciones";
import { interpretar } from "./ajustes";
import { consultarIA, type Turno, type Visitas } from "./ia";
import type { LocalInput } from "./types";

export interface Decision { respuesta: string; acciones: Accion[]; sugerencias: string[] }

const CONSEJOS: [RegExp, string][] = [
  [/visita|poca gente|pocos clientes|escane|no entra/i, "Para sumar visitas: 1) Poné la placa o el QR a la altura de la mano, en el mostrador y las mesas, con un cartel que diga qué ganan al escanear. 2) Pedile a tu equipo que la mencione al cobrar. 3) Publicá una novedad que cambie cada semana. 4) Compartí el enlace en tu estado de WhatsApp y en la bio de Instagram."],
  [/promo|oferta|descuento|novedad/i, "Ideas de promo: algo para los días flojos (por ejemplo, 2x1 los martes), un combo que junte lo que más sale con lo que más margen deja, o un beneficio por traer a un amigo. Que tenga fecha de fin y no la condiciones a dejar reseñas."],
  [/red|instagram|tiktok|publicar|posteo/i, "Para redes: publicá 3 veces por semana (un producto, el detrás de escena y un cliente con permiso), contestá los mensajes en el día y usá siempre la ubicación del local."],
  [/atenci|cliente|queja|reseñ/i, "Para mejorar la atención: saludá apenas entran, avisá los tiempos de espera, contestá todas las reseñas (también las malas, con calma) y preguntá «¿qué mejorarías?» a quienes vuelven seguido."],
];

export async function decidir(mensaje: string, local: LocalInput, historial: Turno[], visitas?: Visitas): Promise<Decision> {
  const ia = await consultarIA(mensaje, local, historial, visitas);
  if (ia) return ia;
  const i = interpretar(mensaje);
  const esPregunta = /\?|^\s*(c[oó]mo|qu[eé]|cu[aá]l|dame|ideas?|ayudame)\b/i.test(mensaje);
  const consejo = CONSEJOS.find(([r]) => r.test(mensaje))?.[1];
  if (consejo && (esPregunta || !i.ajustes.length)) return { respuesta: consejo, acciones: [], sugerencias: [] };
  if (!i.ajustes.length) return { respuesta: i.aclaracion ?? "No estoy seguro de qué cambiar. Decime por ejemplo «fondo más oscuro», «botones redondos» o «letras más grandes».", acciones: [], sugerencias: [] };
  const parcial = i.noEntendi.length ? `Esta parte no la entendí: «${i.noEntendi.join("», «")}».` : "";
  return { respuesta: parcial, acciones: i.ajustes, sugerencias: [] };
}
