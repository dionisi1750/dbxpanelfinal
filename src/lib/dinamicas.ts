// Dinámicas del chat: botones rápidos según lo que falta, resumen semanal y ayuda para vender. Todo se calcula en el navegador.
import type { LocalInput, Stats } from "./types";

export interface Rapida { etiqueta: string; mensaje: string }
const r = (etiqueta: string, mensaje = etiqueta): Rapida => ({ etiqueta, mensaje });

export const PROMO = r("Promo de la semana", "Armame la promo de la semana");

export function accionesRapidas(local: LocalInput, vendedor = false): Rapida[] {
  if (vendedor) return [
    r("Mensaje para ofrecer DBX", "Armame un mensaje de WhatsApp para ofrecerle DBX a este local"),
    r("«Es caro»", "El dueño del local me dice que es caro, ¿qué le respondo?"),
    r("«Ya tengo Instagram»", "El dueño del local me dice que ya tiene Instagram, ¿qué le respondo?"),
    r("Cómo presentarlo", "¿Cómo presento DBX en persona en un minuto?"),
  ];
  const faltan = [
    !local.whatsapp && r("Agregar WhatsApp", "Quiero agregar mi WhatsApp"),
    !local.horarios && r("Cargar horarios", "Quiero cargar mis horarios"),
    !local.maps_url && r("Agregar ubicación", "Quiero agregar mi ubicación de Google Maps"),
    !local.instagram && r("Agregar Instagram", "Quiero agregar mi Instagram"),
    !local.review_url && r("Enlace de reseñas", "Quiero agregar mi enlace de reseñas de Google"),
  ].filter((x): x is Rapida => Boolean(x));
  return [PROMO, ...faltan.slice(0, 3), r("Más visitas", "¿Qué hago para tener más visitas?")];
}

const dia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function resumenSemanal(porDia: Stats["porDia"], local: LocalInput, hoy = new Date()): string {
  const hace = (n: number) => dia(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - n));
  const sumar = (desde: string, hasta: string) => porDia.filter((d) => d.fecha >= desde && d.fecha <= hasta).reduce((t, d) => t + d.cantidad, 0);
  const actual = sumar(hace(6), hace(0)), anterior = sumar(hace(13), hace(7));
  const dif = actual - anterior;
  const comparacion = dif === 0 ? "igual que la semana anterior" : `${Math.abs(dif)} ${dif > 0 ? "más" : "menos"} que la semana anterior`;
  const consejo = !local.whatsapp ? "cargá tu WhatsApp para que te puedan escribir."
    : !local.horarios ? "cargá tus horarios, así no tienen que preguntarlos."
    : !local.maps_url ? "agregá tu ubicación de Google Maps."
    : actual === 0 ? "poné el QR en el mostrador, con un cartel que invite a escanearlo."
    : dif < 0 ? "publicá una novedad para dar un motivo para volver a entrar."
    : "seguí así: pedile a tu equipo que mencione el QR al cobrar.";
  return `Últimos 7 días: ${actual} visita${actual === 1 ? "" : "s"} (${comparacion}). Para hacer esta semana: ${consejo}`;
}

export const VENTAS: [RegExp, string][] = [
  [/caro|precio|plata|cuesta|sale/i, "Podés decir: «Se paga una sola vez, no hay cuota mensual, y el soporte 24/7 es gratis. Con que te traiga un par de clientes, ya se pagó»."],
  [/instagram|redes|facebook/i, "Podés decir: «Instagram queda, no lo reemplaza. Con un solo toque tu cliente llega a tu Instagram, tu WhatsApp, tu ubicación, tus horarios y tus reseñas»."],
  [/./, "Mensaje para mandar: «Hola, soy de DBX. Armamos una tarjeta digital con QR y NFC para tu local: tu cliente la escanea y tiene tu WhatsApp, ubicación, horarios, redes y reseñas. Pago único y soporte 24/7 gratis. ¿Te muestro un ejemplo?»"],
];
