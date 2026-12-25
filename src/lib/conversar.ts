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

const NO_PUEDO = "Eso no lo puedo hacer desde el chat. ";
const LIMITES: [RegExp, string][] = [
  [/(premio|descuento|regalo|sorteo).*(reseñ|estrella)|(reseñ|estrella).*(premio|descuento|regalo|sorteo)/i, "Google no permite premiar opiniones. Puedo ponerle al botón un texto neutro, como «Contanos tu experiencia»."],
  [/\b(sac|quit|ocult|borr|elimin)\S*\s.*reseñ/i, "El botón de reseñas se muestra siempre, para que cualquier persona pueda opinar. Sí puedo cambiarle el texto o moverlo más abajo."],
  [/\b(cambi|sub|reemplaz|carg)\S*\s+(el |la |mi |otro |otra |un |una |las |los |mis )?(nuev[oa] )?(logo|fotos?|pdf)(?!\S)(?!.*(grande|chico|tama|forma|redond|c[ií]rculo))/i, "Los archivos se cargan en la pestaña «Contenido». Si no ves la opción del logo, pedilo por «Ayuda por WhatsApp»."],
  [/\b(cambi)\S*\s.*(enlace|link|url|direcci[oó]n web) de (la |mi )?p[aá]gina/i, "Cambiar el enlace rompería los QR y placas ya impresos, así que lo ve soporte."],
  [/\b(cobr|carrito|tienda online|vender online|mercado ?pago)/i, "La página no cobra ni tiene carrito. Si ya usás un servicio para eso, puedo agregar un botón con su enlace."],
];

export async function decidir(mensaje: string, local: LocalInput, historial: Turno[], visitas?: Visitas): Promise<Decision> {
  const ia = await consultarIA(mensaje, local, historial, visitas);
  if (ia) return ia;
  const limite = LIMITES.find(([r]) => r.test(mensaje))?.[1];
  if (limite) return { respuesta: NO_PUEDO + limite, acciones: [], sugerencias: [] };
  const i = interpretar(mensaje);
  const esPregunta = /\?|^\s*(c[oó]mo|qu[eé]|cu[aá]l|dame|ideas?|ayudame)\b/i.test(mensaje);
  const consejo = CONSEJOS.find(([r]) => r.test(mensaje))?.[1];
  if (consejo && (esPregunta || !i.ajustes.length)) return { respuesta: consejo, acciones: [], sugerencias: [] };
  if (!i.ajustes.length) return { respuesta: i.aclaracion ?? "No estoy seguro de qué cambiar. Decime por ejemplo «fondo más oscuro», «botones redondos» o «letras más grandes».", acciones: [], sugerencias: [] };
  const parcial = i.noEntendi.length ? `Esta parte no la entendí: «${i.noEntendi.join("», «")}».` : "";
  return { respuesta: parcial, acciones: i.ajustes, sugerencias: [] };
}
