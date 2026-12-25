// Asistente de diseño: decide estilo, colores, tipografía, animaciones y orden a partir del logo y de lo que cuenta el cliente.
import { builtinPlantillas, presetVisual } from "./defaults";
import { legible, luminance, mix, saturation, toHex, type Paleta, type RGB } from "./palette";
import type { ConfigVisual, LocalInput } from "./types";

export const RUBROS = [
  { id: "gastronomia", nombre: "Restaurante / Gastronomía" }, { id: "cafe", nombre: "Café / Panadería" },
  { id: "belleza", nombre: "Belleza / Peluquería / Barbería" }, { id: "moda", nombre: "Moda / Indumentaria" },
  { id: "salud", nombre: "Salud / Consultorio" }, { id: "tecnologia", nombre: "Tecnología / Servicios" },
  { id: "fitness", nombre: "Fitness / Deporte" }, { id: "turismo", nombre: "Turismo / Hotelería" },
  { id: "comercio", nombre: "Tienda / Comercio" }, { id: "otro", nombre: "Otro" },
];
export const AMBIENTES = [
  { id: "elegante", nombre: "Elegante y sobrio" }, { id: "moderno", nombre: "Moderno y limpio" },
  { id: "calido", nombre: "Cálido y cercano" }, { id: "divertido", nombre: "Divertido y colorido" },
  { id: "premium", nombre: "Premium y exclusivo" }, { id: "juvenil", nombre: "Juvenil y urbano" },
  { id: "natural", nombre: "Natural y relajado" }, { id: "audaz", nombre: "Audaz e impactante" },
];
export const OBJETIVOS = [
  { id: "whatsapp", nombre: "Que me escriban por WhatsApp" }, { id: "turnos", nombre: "Que reserven un turno" },
  { id: "carta", nombre: "Que vean mi carta o catálogo" }, { id: "visitas", nombre: "Que me visiten (ubicación y horarios)" },
  { id: "redes", nombre: "Que me sigan en redes" }, { id: "resenas", nombre: "Que me dejen reseñas" },
];
export const MOVIMIENTOS = [
  { id: "sutil", nombre: "Sutil", desc: "Casi imperceptible" },
  { id: "equilibrado", nombre: "Equilibrado", desc: "Entrada suave y respuesta al tocar" },
  { id: "dinamico", nombre: "Dinámico", desc: "Con más vida y vibración" },
];
export interface Funciones { turnos: boolean; galeria: boolean; video: boolean; faq: boolean; compartir: boolean; contacto: boolean; abierto: boolean }
export interface Respuestas { rubro: string; ambiente: string; objetivo: string; movimiento: string; variante: number; funciones?: Funciones }
export interface Resultado {
  plantilla: string; nombreEstilo: string; conLogo: boolean; visual: ConfigVisual; bienvenida: string; colores: string[];
  explicacion: { titulo: string; detalle: string }[]; pasos: string[]; pendientes: string[];
}

const DARK = ["oscuro", "neon", "barberia", "tech", "glass", "aurora"];
const RUBRO_PLANT: Record<string, string[]> = {
  gastronomia: ["gastronomia", "clasico", "minimalista", "oscuro"], cafe: ["gastronomia", "pastel", "minimalista", "clasico"],
  belleza: ["barberia", "pastel", "oscuro", "glass"], moda: ["ropa", "brutalista", "minimalista", "pastel"],
  salud: ["minimalista", "clasico", "glass", "pastel"], tecnologia: ["tech", "glass", "aurora", "oscuro"],
  fitness: ["neon", "brutalista", "oscuro", "tech"], turismo: ["aurora", "clasico", "glass", "minimalista"],
  comercio: ["minimalista", "pastel", "clasico", "ropa"], otro: ["minimalista", "oscuro", "clasico", "glass"],
};
const AMB_PLANT: Record<string, string[]> = {
  elegante: ["clasico", "oscuro", "barberia"], moderno: ["minimalista", "glass", "tech"], calido: ["gastronomia", "pastel", "clasico"],
  divertido: ["pastel", "neon", "aurora"], premium: ["oscuro", "clasico", "glass"], juvenil: ["neon", "brutalista", "aurora"],
  natural: ["minimalista", "gastronomia", "pastel"], audaz: ["brutalista", "neon", "ropa"],
};
const FUENTE: Record<string, string> = { elegante: "elegant", moderno: "modern", calido: "friendly", divertido: "friendly", premium: "fashion", juvenil: "space", natural: "elegant", audaz: "heritage" };
const FUENTE_NOMBRE: Record<string, string> = { elegant: "Cormorant Garamond + Work Sans", modern: "Sora + DM Sans", friendly: "Nunito + Source Sans 3", fashion: "Bodoni Moda + Montserrat", space: "Space Grotesk + Inter", heritage: "Oswald + Open Sans", editorial: "Playfair Display + Lato", mono: "Space Mono + Roboto" };
const BOTONES: Record<string, string> = { elegante: "contorno", moderno: "solido", calido: "sombra", divertido: "pill", premium: "contorno", juvenil: "3d", natural: "pill", audaz: "3d" };
const RADIO: Record<string, number> = { elegante: 6, moderno: 14, calido: 18, divertido: 24, premium: 4, juvenil: 12, natural: 22, audaz: 0 };
const SEPARACION: Record<string, number> = { elegante: 16, moderno: 12, calido: 14, divertido: 12, premium: 18, juvenil: 10, natural: 16, audaz: 14 };
const SIN_LOGO: Record<string, RGB> = { elegante: [160, 130, 80], moderno: [37, 99, 235], calido: [190, 80, 50], divertido: [219, 39, 119], premium: [190, 155, 60], juvenil: [124, 58, 237], natural: [74, 124, 89], audaz: [225, 50, 50] };
const ORDEN: Record<string, string[]> = {
  whatsapp: ["whatsapp", "turnos", "ubicacion", "horarios", "redes", "galeria", "faq", "resena", "video", "extras"],
  turnos: ["turnos", "whatsapp", "ubicacion", "horarios", "redes", "galeria", "resena", "faq", "video", "extras"],
  carta: ["video", "whatsapp", "galeria", "ubicacion", "horarios", "redes", "resena", "faq", "turnos", "extras"],
  visitas: ["ubicacion", "horarios", "whatsapp", "turnos", "galeria", "redes", "resena", "faq", "video", "extras"],
  redes: ["redes", "galeria", "video", "whatsapp", "turnos", "ubicacion", "horarios", "resena", "faq", "extras"],
  resenas: ["resena", "whatsapp", "turnos", "redes", "ubicacion", "horarios", "galeria", "faq", "video", "extras"],
};
/** [con carta, con turnos, sin nada de eso]: nunca se menciona algo que la página no tiene. */
const BIENVENIDA: Record<string, [string, string, string]> = {
  gastronomia: ["¡Bienvenido a {local}! Mirá la carta y venite a disfrutar.", "¡Bienvenido a {local}! Reservá y venite a disfrutar.", "¡Bienvenido a {local}! Te esperamos para que disfrutes."],
  cafe: ["¡Hola! Mirá la carta de {local} y pasá a probar algo rico.", "¡Hola! Reservá tu lugar en {local}.", "¡Hola! Pasá por {local}, hay algo rico esperándote."],
  belleza: ["Mirá el catálogo de {local} y vení a verte increíble.", "En {local} te esperamos. Reservá tu turno cuando quieras.", "En {local} te esperamos para que te veas y te sientas increíble."],
  moda: ["Descubrí lo nuevo de {local}. Mirá el catálogo.", "Descubrí lo nuevo de {local}. Reservá tu visita.", "Descubrí lo nuevo de {local}."],
  salud: ["Bienvenido a {local}. Conocé nuestros servicios.", "Bienvenido a {local}. Reservá tu turno cuando quieras.", "Bienvenido a {local}. Cuidamos de vos."],
  tecnologia: ["Esto es {local}. Mirá el catálogo de lo que hacemos.", "Esto es {local}. Reservá un turno y contanos qué necesitás.", "Esto es {local}. Contanos qué necesitás."],
  fitness: ["Bienvenido a {local}. Mirá nuestras actividades y empezá hoy.", "Bienvenido a {local}. Reservá tu turno y empezá hoy.", "Bienvenido a {local}. Tu mejor versión empieza hoy."],
  turismo: ["Bienvenido a {local}. Mirá lo que ofrecemos.", "Bienvenido a {local}. Reservá tu lugar.", "Bienvenido a {local}. Tu próxima experiencia empieza acá."],
  comercio: ["¡Hola! Mirá el catálogo de {local}.", "¡Hola! Reservá tu turno en {local}.", "¡Hola! Bienvenido a {local}."],
  otro: ["Bienvenido a {local}. Mirá lo que ofrecemos.", "Bienvenido a {local}. Reservá tu turno cuando quieras.", "Bienvenido a {local}. Todo lo que necesitás, a un toque."],
};
export const PERFIL_AMBIENTE: Record<string, { fuente: string; botones: string; radio: number; sep: number }> = Object.fromEntries(
  Object.keys(FUENTE).map((a) => [a, { fuente: FUENTE[a]!, botones: BOTONES[a]!, radio: RADIO[a]!, sep: SEPARACION[a]! }]),
);
const nombreDe = (lista: { id: string; nombre: string }[], id: string) => lista.find((x) => x.id === id)?.nombre ?? id;
const nombrePlantilla = (id: string) => builtinPlantillas.find((p) => p.id === id)?.nombre ?? id;

export function paletaSinLogo(ambiente: string): Paleta {
  const acento = SIN_LOGO[ambiente] ?? SIN_LOGO.moderno!;
  return { colores: [acento], acento, secundario: mix(acento, [0, 0, 0], 0.45) };
}

function ranking(p: Paleta, r: Respuestas) {
  const sc: Record<string, number> = Object.fromEntries(builtinPlantillas.map((b) => [b.id, 0]));
  (RUBRO_PLANT[r.rubro] ?? RUBRO_PLANT.otro!).forEach((id, i) => (sc[id]! += 4 - i));
  (AMB_PLANT[r.ambiente] ?? []).forEach((id, i) => (sc[id]! += 4 - i));
  const sat = saturation(p.acento), lum = luminance(p.acento);
  if (sat < 0.2) ["minimalista", "clasico", "oscuro"].forEach((id) => (sc[id]! += 1));
  if (sat > 0.6) ["ropa", "neon", "aurora"].forEach((id) => (sc[id]! += 1));
  if (lum > 0.8) ["oscuro", "glass", "aurora"].forEach((id) => (sc[id]! += 2));
  if (lum < 0.15) ["minimalista", "clasico", "pastel"].forEach((id) => (sc[id]! += 2));
  return Object.entries(sc).sort((a, b) => b[1] - a[1]).map(([id, puntos]) => ({ id, puntos }));
}

export function generarDiseno(p: Paleta, r: Respuestas, local: LocalInput, conLogo: boolean): Resultado {
  const rank = ranking(p, r);
  const elegido = rank[r.variante % 3]!;
  const id = elegido.id;
  const base = presetVisual(id);
  const lum = luminance(p.acento);

  // tema claro/oscuro
  let oscuro = DARK.includes(id);
  let motivoTema = `el estilo «${nombrePlantilla(id)}» se luce mejor ${oscuro ? "sobre fondo oscuro" : "sobre fondo claro"}`;
  if (lum > 0.8) { oscuro = true; motivoTema = "el color principal es muy claro y casi no se leería sobre blanco"; }
  else if (lum < 0.15 && !["neon", "aurora", "tech"].includes(id)) { oscuro = false; motivoTema = "el color principal es muy oscuro y se pierde sobre fondo negro"; }

  // fondo y acento
  const fondoClaro = mix(p.acento, [255, 255, 255], 0.93);
  const fondoOscuro = mix(p.acento, [10, 10, 14], 0.86);
  const fondoRGB = oscuro ? fondoOscuro : fondoClaro;
  const acento = legible(p.acento, fondoRGB);
  const vivo = ["divertido", "juvenil", "audaz"].includes(r.ambiente);
  const sobrio = ["elegante", "premium"].includes(r.ambiente);
  let fondo = { ...base.fondo };
  let motivoFondo: string;
  if (vivo || r.ambiente === "calido") {
    const seg = oscuro ? mix(p.secundario, [0, 0, 0], 0.88) : mix(p.secundario, [255, 255, 255], 0.88);
    fondo = { ...fondo, tipo: "degradado", valor: toHex(fondoRGB), colores: [toHex(fondoRGB), toHex(seg)], angulo: vivo ? 150 : 170 };
    motivoFondo = conLogo && p.colores.length > 1 ? "degradado entre los dos colores de tu logo, con intensidad baja para que el contenido mande" : `degradado suave ${conLogo ? "a partir del color de tu logo" : "a partir del color del ambiente"}, para que el contenido mande`;
  } else if (sobrio && oscuro) {
    fondo = { ...fondo, tipo: "degradado", valor: toHex(fondoRGB), colores: [toHex(fondoRGB), toHex(mix(fondoRGB, [0, 0, 0], 0.6))], angulo: 180 };
    motivoFondo = `degradado muy sutil ${conLogo ? "del color del logo" : "del color principal"} hacia negro, para dar profundidad sin distraer`;
  } else {
    fondo = { ...fondo, tipo: "color", valor: toHex(fondoRGB) };
    motivoFondo = `color liso teñido con el tono ${conLogo ? "de tu logo" : "principal"}: limpio y coherente`;
  }

  // animaciones acordes al ambiente
  const mov = sobrio && r.movimiento === "dinamico" ? "equilibrado" : r.movimiento;
  const fn: Funciones = r.funciones ?? { turnos: true, galeria: true, video: true, faq: true, compartir: true, contacto: true, abierto: base.efectos.abierto };
  const efectos = { ...base.efectos, entrada: true, microinteracciones: mov !== "sutil", haptica: mov === "dinamico", orbita: mov === "dinamico" && !sobrio && (oscuro || ["glass", "aurora"].includes(id)), compartir: fn.compartir, contacto: fn.contacto, abierto: fn.abierto };
  const motivoMov = sobrio && r.movimiento === "dinamico"
    ? "pediste movimiento dinámico, pero en un ambiente sobrio lo bajé a «equilibrado»: las animaciones fuertes le restan elegancia"
    : mov === "sutil" ? "solo una entrada suave de las tarjetas, sin efectos al tocar"
    : mov === "equilibrado" ? "entrada suave de las tarjetas y respuesta visual al tocar cada botón"
    : "entrada animada, respuesta al tocar, vibración en celulares" + (efectos.orbita ? " y un fondo orbital sutil" : "");

  // estilo de botones
  let estilo = BOTONES[r.ambiente] ?? "solido";
  if (id === "glass") estilo = "vidrio"; else if (id === "neon") estilo = "neon"; else if (id === "brutalista") estilo = "3d";
  if (estilo === "3d" && !["juvenil", "audaz"].includes(r.ambiente) && id !== "brutalista") estilo = "solido";

  const fuente = r.rubro === "gastronomia" ? "editorial" : r.rubro === "moda" ? "fashion" : r.rubro === "tecnologia" ? "modern" : (FUENTE[r.ambiente] ?? base.fuente);
  const radio = id === "ropa" || id === "brutalista" ? 0 : (RADIO[r.ambiente] ?? base.radio);
  const sep = SEPARACION[r.ambiente] ?? 12;
  const izq = ["moda", "tecnologia", "fitness"].includes(r.rubro) || ["audaz", "juvenil"].includes(r.ambiente);
  const orden = ORDEN[r.objetivo] ?? ORDEN.whatsapp!;

  // textos
  const wa = { whatsapp: r.rubro === "gastronomia" || r.rubro === "comercio" ? "Pedí por WhatsApp" : "Escribinos por WhatsApp", turnos: "Escribinos para tu turno", carta: "Consultá por WhatsApp", visitas: "Escribinos por WhatsApp", redes: "Escribinos por WhatsApp", resenas: "Escribinos por WhatsApp" }[r.objetivo] ?? "Escribinos por WhatsApp";
  const textos: Record<string, string> = {
    whatsapp: r.ambiente === "calido" ? "Hablemos por WhatsApp" : wa,
    maps: r.objetivo === "visitas" ? "Visitanos · Cómo llegar" : "Cómo llegar",
    instagram: "Seguinos en Instagram", facebook: "Seguinos en Facebook", tiktok: "Mirá nuestro TikTok", web: "Conocé nuestra web", tel: "Llamanos",
  };
  const textoResena = r.ambiente === "calido" || r.ambiente === "natural" ? "Contanos tu experiencia" : "Dejanos tu reseña en Google";

  // logo adaptado a su forma real
  let logo = { ...base.logo };
  let motivoLogo = "Mantuve el formato estándar del logo.";
  if (conLogo && p.logo) {
    const { aspecto, transparente } = p.logo;
    if (aspecto >= 1.7) { logo = { forma: "libre", tam: 104, borde: false }; motivoLogo = "Tu logo es muy horizontal (tipo nombre escrito): lo dejé completo, sin recortar y más grande para que se lea."; }
    else if (aspecto >= 1.25) { logo = { forma: "libre", tam: 92, borde: false }; motivoLogo = "Tu logo es algo ancho: lo muestro completo, sin recorte ni marco."; }
    else if (aspecto <= 0.75) { logo = { forma: "libre", tam: 88, borde: false }; motivoLogo = "Tu logo es vertical: lo muestro completo, sin recortarlo."; }
    else if (transparente) { logo = { forma: "libre", tam: 84, borde: false }; motivoLogo = "Tu logo tiene fondo transparente: lo muestro tal cual, sin marco, para que se integre al diseño."; }
    else {
      const redondo = ["calido", "natural", "divertido", "juvenil", "moderno"].includes(r.ambiente);
      logo = { forma: redondo ? "circulo" : "redondeado", tam: 76, borde: true };
      motivoLogo = `Tu logo es cuadrado y tiene fondo propio: lo recorté en ${redondo ? "un círculo" : "un recuadro de esquinas suaves"} con un marco fino.`;
    }
  }
  const ocultas: string[] = [];
  if (!fn.turnos) ocultas.push("turnos");
  if (!fn.faq) ocultas.push("faq");
  if (!fn.galeria) ocultas.push("galeria");
  if (!fn.video && !local.config_visual.carta_url) ocultas.push("video");

  const visual: ConfigVisual = {
    ...base, logo, secciones_ocultas: ocultas, plantilla: id, tema: oscuro ? "oscuro" : "claro", acento: toHex(acento), fuente, radio, estilo_botones: estilo,
    alineacion: izq ? "izquierda" : "centrado", disposicion: sobrio ? "lista" : base.disposicion, separacion: sep, fondo, efectos,
    orden_secciones: orden, textos, texto_boton_resena: textoResena, colores: { texto: "", tarjeta: "" },
  };

  const colores = p.colores.map(toHex);
  const sat = saturation(p.acento);
  const caracter = !conLogo ? "sin logo, partí de un color típico del ambiente que elegiste" : sat < 0.2 ? "tu logo es casi neutro, así que sumé personalidad con la forma y la tipografía" : sat > 0.6 ? "tu logo tiene colores intensos, así que el fondo queda calmo para que el color destaque" : "tu logo tiene colores equilibrados";
  const seg = rank[(r.variante + 1) % 3]!;

  const cv0 = local.config_visual;
  const visibles = [local.whatsapp.trim() && "WhatsApp", local.instagram.trim() && "Instagram", local.tiktok.trim() && "TikTok", local.facebook.trim() && "Facebook", local.web.trim() && "web",
    local.telefono.trim() && "teléfono", local.maps_url.trim() && "ubicación", local.horarios.trim() && "horarios", cv0.carta_url && "carta", cv0.galeria_fotos.length > 0 && "fotos", fn.turnos && "turnos", "reseñas de Google"].filter(Boolean) as string[];
  const pendientes: string[] = [];
  if (!local.logo_url) pendientes.push("Subí el logo del local: hoy la página se ve sin identidad.");
  if (r.objetivo === "whatsapp" && !local.whatsapp.trim()) pendientes.push("Cargá el WhatsApp: es el botón principal que elegiste.");
  if (r.objetivo === "visitas" && !local.maps_url.trim()) pendientes.push("Cargá el enlace de Google Maps para que te encuentren.");
  if (r.objetivo === "visitas" && !local.horarios.trim()) pendientes.push("Cargá los horarios.");
  if (r.objetivo === "carta" && !local.config_visual.carta_url) pendientes.push("Subí la carta o catálogo en PDF (pestaña Contenido).");
  if (r.objetivo === "redes" && !local.instagram.trim()) pendientes.push("Cargá el Instagram del local.");
  if (r.objetivo === "resenas" && !local.review_url.trim() && !local.place_id.trim()) pendientes.push("Cargá el enlace de Google Reseñas.");
  if (!local.config_visual.galeria_fotos.length) pendientes.push("Sumá 3 o 4 fotos: las páginas con imágenes generan más confianza.");
  if (!local.config_visual.promo.activo) pendientes.push("Publicá una novedad o promo para dar un motivo de volver.");

  return {
    plantilla: id, nombreEstilo: nombrePlantilla(id), conLogo, visual, colores, pendientes,
    bienvenida: (BIENVENIDA[r.rubro] ?? BIENVENIDA.otro)![local.config_visual.carta_url ? 0 : r.objetivo === "turnos" && fn.turnos ? 1 : 2],
    pasos: [
      conLogo ? "Leyendo tu logo…" : "No hay logo: partiendo de un color típico del ambiente…",
      conLogo ? `Encontré ${p.colores.length} color${p.colores.length > 1 ? "es" : ""} dominante${p.colores.length > 1 ? "s" : ""}` : "Armando una paleta para ese ambiente…",
      `Color principal: ${toHex(p.acento)}`,
      `Evaluando 12 estilos para ${nombreDe(RUBROS, r.rubro).toLowerCase()} con ambiente ${nombreDe(AMBIENTES, r.ambiente).toLowerCase()}…`,
      `Mejor coincidencia: «${nombrePlantilla(id)}» (${elegido.puntos} puntos)`,
      "Verificando contraste y legibilidad…", "Eligiendo tipografía y forma de los botones…",
      `Calibrando animaciones (${mov})…`, "Ordenando las tarjetas según tu objetivo…", "Redactando los textos de los botones…", "Listo.",
    ],
    explicacion: [
      { titulo: "Logo", detalle: conLogo ? motivoLogo : "No usé logo para este diseño." },
      { titulo: "Colores", detalle: conLogo ? `Tomé ${toHex(acento)} de tu logo como color de acento (${caracter}). ${toHex(acento) === toHex(p.acento) ? "Ya tenía buen contraste." : "Lo ajusté levemente para que se lea bien sobre el fondo."}` : `Elegí ${toHex(acento)} como color de acento: es un tono típico de un ambiente ${nombreDe(AMBIENTES, r.ambiente).toLowerCase()}. Con un logo cargado uso sus colores.` },
      { titulo: `Estilo «${nombrePlantilla(id)}»`, detalle: `De 12 estilos, es el que mejor combina con ${nombreDe(RUBROS, r.rubro).toLowerCase()} y un ambiente ${nombreDe(AMBIENTES, r.ambiente).toLowerCase()}. La segunda opción era «${nombrePlantilla(seg.id)}»: probá otra variante si querés verla.` },
      { titulo: oscuro ? "Tema oscuro" : "Tema claro", detalle: `Porque ${motivoTema}.` },
      { titulo: "Fondo", detalle: `Usé un ${motivoFondo}.` },
      { titulo: "Tipografía", detalle: `${FUENTE_NOMBRE[fuente] ?? fuente}: transmite el carácter ${nombreDe(AMBIENTES, r.ambiente).toLowerCase()}.` },
      { titulo: "Formas y botones", detalle: `Esquinas de ${radio}px, botones ${estilo} y ${sep}px de aire entre tarjetas para que respire.` },
      { titulo: "Animaciones", detalle: `Nivel ${mov}: ${motivoMov}.` },
      { titulo: "Orden de las tarjetas", detalle: `Puse primero lo que más te importa («${nombreDe(OBJETIVOS, r.objetivo).toLowerCase()}») y dejé abajo lo secundario. Las tarjetas sin datos no se muestran.` },
      { titulo: "Qué muestra tu página", detalle: visibles.length ? `${visibles.join(", ")}. Lo que no cargaste no aparece, para que no queden botones vacíos.` : "Todavía casi no tiene datos cargados: sumá WhatsApp, redes y horarios para que la página cumpla lo que promete." },
      { titulo: "Textos", detalle: `Botones con verbo y tono ${nombreDe(AMBIENTES, r.ambiente).toLowerCase()} («${textos.whatsapp}»), y un mensaje de bienvenida pensado para el rubro.` },
    ],
  };
}
