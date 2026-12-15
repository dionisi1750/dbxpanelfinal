// Agenda de turnos: tipos, plantillas por rubro y cálculo de horarios libres.
// Sin red ni estado: se puede probar solo. El servidor (turnos_crear) repite las mismas reglas.

export type TurnoEstado = "pendiente" | "confirmado" | "cancelado" | "completado";
export type TipoAgenda = "peluqueria" | "estetica" | "consultorio" | "restaurante" | "reposteria" | "cancha" | "taller" | "general";

export interface Franja { desde: string; hasta: string }
export interface Servicio { id: string; nombre: string; duracion_min: number; precio: string }
export interface CampoExtra { id: string; label: string; tipo: "text" | "textarea" | "number" | "select"; requerido: boolean; opciones: string[] }

export interface TurnosConfig {
  modo: "off" | "whatsapp" | "agenda";
  tipo: TipoAgenda;
  titulo: string;
  descripcion: string;
  whatsapp: string;
  modo_hora: "hora" | "dia";
  intervalo_min: number;
  duracion_min: number;
  cupo: number;
  anticipacion_horas: number;
  max_dias: number;
  confirmacion: "manual" | "auto";
  pedir_personas: boolean;
  max_personas: number;
  semana: Record<string, Franja[]>;
  bloqueos: string[];
  servicios: Servicio[];
  campos: CampoExtra[];
  mensaje_confirmacion: string;
}

export interface Turno {
  id: string; local_id: string; fecha: string; hora: string | null; duracion_min: number;
  servicio: string | null; nombre: string; whatsapp: string; personas: number | null; notas: string | null;
  extra: Record<string, unknown>; estado: TurnoEstado; created_at: string;
}
export interface Ocupado { fecha: string; hora: string | null; duracion_min: number }

export interface PreguntaGuia {
  key: "duracion_min" | "intervalo_min" | "cupo" | "anticipacion_horas" | "max_dias" | "max_personas";
  pregunta: string;
  ayuda: string;
  unidad: string;
  min: number;
  max: number;
  paso?: number;
}

export interface TipoInfo {
  id: TipoAgenda;
  nombre: string;
  emoji: string;
  resumen: string;
  palabra: string;          // cómo le decimos al pedido: turno / reserva / pedido
  botonDefault: string;
  serviciosTitulo: string;  // pregunta para la lista de servicios
  serviciosAyuda: string;
  horariosAyuda: string;
  preguntas: PreguntaGuia[];
  preset: Partial<TurnosConfig>;
  consejos: string[];
}

const dias = (lista: number[], franjas: Franja[]): Record<string, Franja[]> => {
  const out: Record<string, Franja[]> = { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] };
  for (const d of lista) out[String(d)] = franjas.map((f) => ({ ...f }));
  return out;
};
const sv = (nombre: string, duracion_min: number, precio = ""): Servicio => ({ id: crearId(), nombre, duracion_min, precio });
const campo = (label: string, tipo: CampoExtra["tipo"], requerido = false, opciones: string[] = []): CampoExtra => ({ id: crearId(), label, tipo, requerido, opciones });
export function crearId() {
  return Math.random().toString(36).slice(2, 9);
}

export const TIPOS: Record<TipoAgenda, TipoInfo> = {
  peluqueria: {
    id: "peluqueria", nombre: "Peluquería y barbería", emoji: "✂️", palabra: "turno",
    resumen: "Cortes, color, barba. Turnos por horario, con un servicio y su duración.",
    botonDefault: "Sacar turno",
    serviciosTitulo: "¿Qué servicios hacés y cuánto dura cada uno?",
    serviciosAyuda: "El cliente elige un servicio y la agenda le muestra solo los horarios donde ese servicio entra completo.",
    horariosAyuda: "Marcá los días que atendés y tus horarios de corte. Si cortás de corrido, usá una sola franja.",
    preguntas: [
      { key: "intervalo_min", pregunta: "¿Cada cuántos minutos arranca un turno?", ayuda: "Si un corte dura 30 min, poné 30. Si querés más flexibilidad, poné 15.", unidad: "min", min: 5, max: 240, paso: 5 },
      { key: "cupo", pregunta: "¿Cuántas personas atienden al mismo tiempo?", ayuda: "Un solo peluquero = 1. Dos sillones con dos profesionales = 2.", unidad: "personas", min: 1, max: 20 },
      { key: "anticipacion_horas", pregunta: "¿Con cuántas horas de anticipación se puede pedir?", ayuda: "Evita turnos de último momento. 2 horas es un buen punto de partida.", unidad: "horas", min: 0, max: 168 },
      { key: "max_dias", pregunta: "¿Con cuántos días de adelanto aceptás turnos?", ayuda: "30 días suele alcanzar. No pongas más de lo que podés asegurar.", unidad: "días", min: 1, max: 120 },
    ],
    preset: {
      modo_hora: "hora", intervalo_min: 30, duracion_min: 30, cupo: 1, anticipacion_horas: 2, max_dias: 30, confirmacion: "manual",
      pedir_personas: false,
      semana: dias([2, 3, 4, 5, 6], [{ desde: "09:00", hasta: "13:00" }, { desde: "16:00", hasta: "20:00" }]),
      servicios: [sv("Corte", 30), sv("Corte y barba", 45), sv("Color", 90), sv("Brushing", 45)],
      campos: [campo("¿Querés contarnos algo del corte? (opcional)", "textarea")],
    },
    consejos: ["Poné la duración real de cada servicio: es lo que evita que los turnos se pisen.", "Dejá libre el día de descanso y los feriados en “Días libres”.", "Confirmá a mano al principio; cuando la agenda ande bien, pasá a confirmación automática."],
  },
  estetica: {
    id: "estetica", nombre: "Estética, uñas y spa", emoji: "💅", palabra: "turno",
    resumen: "Manicuría, masajes, depilación, faciales. Turnos más largos y por profesional.",
    botonDefault: "Reservar turno",
    serviciosTitulo: "¿Qué tratamientos ofrecés y cuánto dura cada uno?",
    serviciosAyuda: "Incluí el tiempo de preparación y limpieza dentro de la duración.",
    horariosAyuda: "Marcá los días y horarios en que atendés tratamientos.",
    preguntas: [
      { key: "intervalo_min", pregunta: "¿Cada cuántos minutos puede empezar un turno?", ayuda: "30 funciona bien para tratamientos de 30, 60 o 90 minutos.", unidad: "min", min: 5, max: 240, paso: 5 },
      { key: "cupo", pregunta: "¿Cuántas profesionales o cabinas trabajan a la vez?", ayuda: "Si atendés sola, poné 1.", unidad: "profesionales", min: 1, max: 20 },
      { key: "anticipacion_horas", pregunta: "¿Con cuántas horas de anticipación se puede reservar?", ayuda: "Para tratamientos largos conviene pedir 12 o 24 horas.", unidad: "horas", min: 0, max: 168 },
      { key: "max_dias", pregunta: "¿Con cuántos días de adelanto aceptás reservas?", ayuda: "", unidad: "días", min: 1, max: 120 },
    ],
    preset: {
      modo_hora: "hora", intervalo_min: 30, duracion_min: 60, cupo: 1, anticipacion_horas: 12, max_dias: 30, confirmacion: "manual",
      semana: dias([2, 3, 4, 5, 6], [{ desde: "10:00", hasta: "13:00" }, { desde: "15:00", hasta: "19:00" }]),
      servicios: [sv("Manicuría", 60), sv("Pedicuría", 60), sv("Limpieza facial", 60), sv("Masaje relajante", 60)],
      campos: [campo("¿Es tu primera vez?", "select", false, ["Sí", "No"]), campo("Alergias o aclaraciones (opcional)", "textarea")],
    },
    consejos: ["Preguntá por alergias: lo ves antes de que llegue la clienta.", "Para tratamientos largos usá más anticipación para no quedarte sin preparar nada."],
  },
  consultorio: {
    id: "consultorio", nombre: "Consultorio y profesionales", emoji: "🩺", palabra: "turno",
    resumen: "Médicos, psicólogos, kinesiólogos, abogados. Citas cortas con datos del paciente.",
    botonDefault: "Pedir turno",
    serviciosTitulo: "¿Qué tipos de consulta atendés y cuánto dura cada una?",
    serviciosAyuda: "Por ejemplo: primera consulta (más larga) y control (más corta).",
    horariosAyuda: "Cargá tus días y franjas de atención. Podés dejar un hueco al mediodía.",
    preguntas: [
      { key: "intervalo_min", pregunta: "¿Cada cuántos minutos arranca una consulta?", ayuda: "Si una consulta dura 20 minutos, poné 20.", unidad: "min", min: 5, max: 240, paso: 5 },
      { key: "cupo", pregunta: "¿Cuántos profesionales atienden a la vez?", ayuda: "Si sos uno solo, poné 1.", unidad: "profesionales", min: 1, max: 20 },
      { key: "anticipacion_horas", pregunta: "¿Con cuántas horas de anticipación se puede pedir un turno?", ayuda: "Así tenés tiempo de organizar la agenda del día.", unidad: "horas", min: 0, max: 168 },
      { key: "max_dias", pregunta: "¿Con cuántos días de adelanto das turnos?", ayuda: "", unidad: "días", min: 1, max: 120 },
    ],
    preset: {
      modo_hora: "hora", intervalo_min: 20, duracion_min: 20, cupo: 1, anticipacion_horas: 4, max_dias: 45, confirmacion: "manual",
      semana: dias([1, 2, 3, 4, 5], [{ desde: "08:00", hasta: "12:00" }, { desde: "15:00", hasta: "19:00" }]),
      servicios: [sv("Primera consulta", 40), sv("Control", 20)],
      campos: [campo("Obra social o prepaga", "text"), campo("Motivo de la consulta (opcional)", "textarea")],
    },
    consejos: ["No pidas datos médicos delicados por este formulario: dejá solo lo necesario para organizar el turno.", "Dejá un margen entre consultas si necesitás tiempo para anotar."],
  },
  restaurante: {
    id: "restaurante", nombre: "Restaurante, bar y café", emoji: "🍽️", palabra: "reserva",
    resumen: "Reservas de mesa por franja horaria y cantidad de personas, con zonas (salón, terraza).",
    botonDefault: "Reservar mesa",
    serviciosTitulo: "¿Qué zonas o ambientes tenés para reservar?",
    serviciosAyuda: "Por ejemplo: salón, terraza, barra. Si no hacés distinción, dejá la lista vacía.",
    horariosAyuda: "Cargá los horarios en que recibís reservas (almuerzo y/o cena). La última reserva termina al cierre de la franja.",
    preguntas: [
      { key: "duracion_min", pregunta: "¿Cuánto tiempo calculás que ocupa una mesa?", ayuda: "Una cena suele ser 90 a 120 minutos.", unidad: "min", min: 15, max: 360, paso: 15 },
      { key: "intervalo_min", pregunta: "¿Cada cuánto se abren reservas?", ayuda: "30 minutos es lo más común (20:00, 20:30, 21:00…).", unidad: "min", min: 15, max: 120, paso: 15 },
      { key: "cupo", pregunta: "¿Cuántas mesas podés reservar al mismo tiempo?", ayuda: "Poné las mesas que querés dejar disponibles para reserva online; el resto queda para quienes llegan sin reservar.", unidad: "mesas", min: 1, max: 100 },
      { key: "max_personas", pregunta: "¿Cuál es el máximo de personas por reserva?", ayuda: "Para grupos más grandes pueden escribirte por WhatsApp.", unidad: "personas", min: 1, max: 50 },
      { key: "anticipacion_horas", pregunta: "¿Con cuántas horas de anticipación se puede reservar?", ayuda: "2 horas evita reservas que no llegás a preparar.", unidad: "horas", min: 0, max: 168 },
      { key: "max_dias", pregunta: "¿Con cuántos días de adelanto aceptás reservas?", ayuda: "", unidad: "días", min: 1, max: 120 },
    ],
    preset: {
      modo_hora: "hora", intervalo_min: 30, duracion_min: 90, cupo: 6, anticipacion_horas: 2, max_dias: 21, confirmacion: "manual",
      pedir_personas: true, max_personas: 10,
      semana: dias([2, 3, 4, 5, 6, 0], [{ desde: "20:00", hasta: "23:30" }]),
      servicios: [sv("Salón", 90), sv("Terraza", 90)],
      campos: [campo("Ocasión especial o aclaraciones (opcional)", "textarea")],
    },
    consejos: ["La cantidad de mesas es lo que limita las reservas: empezá con pocas y subila si ves que sobra lugar.", "Dejá fuera de la reserva online las mesas que querés para quienes llegan sin avisar.", "Confirmá a mano los fines de semana si querés controlar cada reserva."],
  },
  reposteria: {
    id: "reposteria", nombre: "Repostería y pedidos por encargo", emoji: "🎂", palabra: "pedido",
    resumen: "Tortas y mesas dulces por encargo: el cliente elige el día de entrega y cuenta qué quiere.",
    botonDefault: "Hacer un pedido",
    serviciosTitulo: "¿Qué productos aceptás por encargo?",
    serviciosAyuda: "La duración no se usa en este tipo de agenda: solo importan el día de entrega y el cupo.",
    horariosAyuda: "Marcá los días en que entregás o se retira. El horario indica en qué franja pueden pasar a buscar.",
    preguntas: [
      { key: "cupo", pregunta: "¿Cuántos pedidos podés hacer por día?", ayuda: "Pensá en tu capacidad real de horno y tiempo. Cuando se llena el día, no se puede elegir.", unidad: "pedidos", min: 1, max: 100 },
      { key: "anticipacion_horas", pregunta: "¿Con cuántas horas de anticipación necesitás el pedido?", ayuda: "72 horas (3 días) es lo habitual para tortas decoradas.", unidad: "horas", min: 0, max: 720, paso: 12 },
      { key: "max_dias", pregunta: "¿Hasta cuántos días antes aceptás pedidos?", ayuda: "Para fechas grandes (Navidad, casamientos) conviene abrir con más tiempo.", unidad: "días", min: 1, max: 120 },
    ],
    preset: {
      modo_hora: "dia", intervalo_min: 30, duracion_min: 30, cupo: 3, anticipacion_horas: 72, max_dias: 60, confirmacion: "manual",
      semana: dias([1, 2, 3, 4, 5, 6], [{ desde: "10:00", hasta: "18:00" }]),
      servicios: [sv("Torta", 0), sv("Mesa dulce", 0), sv("Cupcakes", 0), sv("Box de regalo", 0)],
      campos: [
        campo("Cantidad de porciones", "number", true), campo("Sabor o relleno", "text", true),
        campo("Mensaje o decoración (opcional)", "textarea"), campo("¿Retiro o envío?", "select", true, ["Retiro en el local", "Envío a domicilio"]),
      ],
    },
    consejos: ["Poné un cupo que puedas cumplir aunque sea un fin de semana de mucho trabajo.", "Bloqueá en “Días libres” las fechas pico en las que ya no tomás más pedidos.", "Con confirmación manual podés ajustar precio y detalles por WhatsApp antes de aceptar."],
  },
  cancha: {
    id: "cancha", nombre: "Canchas y alquileres por hora", emoji: "⚽", palabra: "reserva",
    resumen: "Canchas de fútbol, pádel, salones o estudios: alquiler por franjas de una hora o más.",
    botonDefault: "Reservar cancha",
    serviciosTitulo: "¿Qué espacios o duraciones ofrecés?",
    serviciosAyuda: "Por ejemplo: cancha 1 por 1 hora, cancha 1 por 1 hora y media.",
    horariosAyuda: "Cargá los horarios de apertura. Las reservas empiezan dentro de esas franjas.",
    preguntas: [
      { key: "duracion_min", pregunta: "¿Cuánto dura un alquiler normal?", ayuda: "Si tenés varios servicios, cada uno trae su propia duración.", unidad: "min", min: 30, max: 480, paso: 30 },
      { key: "intervalo_min", pregunta: "¿Cada cuánto arranca un alquiler?", ayuda: "60 si alquilás por hora exacta; 30 si aceptás medias horas.", unidad: "min", min: 15, max: 120, paso: 15 },
      { key: "cupo", pregunta: "¿Cuántas canchas o espacios iguales tenés?", ayuda: "Con 2 canchas iguales, dos personas pueden reservar el mismo horario.", unidad: "espacios", min: 1, max: 30 },
      { key: "anticipacion_horas", pregunta: "¿Con cuántas horas de anticipación se puede reservar?", ayuda: "", unidad: "horas", min: 0, max: 168 },
      { key: "max_dias", pregunta: "¿Con cuántos días de adelanto aceptás reservas?", ayuda: "", unidad: "días", min: 1, max: 120 },
    ],
    preset: {
      modo_hora: "hora", intervalo_min: 60, duracion_min: 60, cupo: 1, anticipacion_horas: 2, max_dias: 14, confirmacion: "manual",
      pedir_personas: false,
      semana: dias([0, 1, 2, 3, 4, 5, 6], [{ desde: "16:00", hasta: "23:00" }]),
      servicios: [sv("1 hora", 60), sv("1 hora y media", 90)],
      campos: [campo("Nombre del equipo o grupo (opcional)", "text")],
    },
    consejos: ["Si pedís seña, aclaralo en el mensaje de confirmación.", "Si tenés varias canchas distintas, cargalas como servicios separados."],
  },
  taller: {
    id: "taller", nombre: "Taller y servicio técnico", emoji: "🔧", palabra: "turno",
    resumen: "Mecánica, service, reparaciones: se reserva el día de ingreso y se cuenta qué le pasa.",
    botonDefault: "Pedir turno",
    serviciosTitulo: "¿Qué trabajos o servicios hacés?",
    serviciosAyuda: "El cliente elige el trabajo y te cuenta el detalle en el formulario.",
    horariosAyuda: "Marcá los días en que recibís equipos. El horario indica el rango de recepción.",
    preguntas: [
      { key: "cupo", pregunta: "¿Cuántos ingresos podés recibir por día?", ayuda: "Pensá en tu espacio y en cuántos trabajos terminás por día.", unidad: "ingresos", min: 1, max: 50 },
      { key: "anticipacion_horas", pregunta: "¿Con cuántas horas de anticipación necesitás el aviso?", ayuda: "24 horas te da tiempo a pedir repuestos si hace falta.", unidad: "horas", min: 0, max: 336, paso: 6 },
      { key: "max_dias", pregunta: "¿Con cuántos días de adelanto das turnos?", ayuda: "", unidad: "días", min: 1, max: 120 },
    ],
    preset: {
      modo_hora: "dia", intervalo_min: 30, duracion_min: 30, cupo: 4, anticipacion_horas: 24, max_dias: 30, confirmacion: "manual",
      semana: dias([1, 2, 3, 4, 5], [{ desde: "08:00", hasta: "17:00" }]),
      servicios: [sv("Service completo", 0), sv("Cambio de aceite y filtros", 0), sv("Frenos", 0), sv("Diagnóstico", 0)],
      campos: [campo("Marca y modelo", "text", true), campo("Patente (opcional)", "text"), campo("¿Qué le pasa o qué necesitás?", "textarea", true)],
    },
    consejos: ["Pedí marca y modelo siempre: te permite preparar repuestos antes.", "Con cupo bajo evitás acumular trabajo; subilo cuando veas que te sobra tiempo."],
  },
  general: {
    id: "general", nombre: "Otro rubro (agenda general)", emoji: "📅", palabra: "turno",
    resumen: "Agenda simple por horario para cualquier negocio. Vos definís todo.",
    botonDefault: "Sacar turno",
    serviciosTitulo: "¿Qué servicios ofrecés? (opcional)",
    serviciosAyuda: "Si ofrecés una sola cosa, dejá la lista vacía y usá la duración general.",
    horariosAyuda: "Marcá los días y franjas en que atendés.",
    preguntas: [
      { key: "duracion_min", pregunta: "¿Cuánto dura un turno?", ayuda: "", unidad: "min", min: 5, max: 480, paso: 5 },
      { key: "intervalo_min", pregunta: "¿Cada cuántos minutos arranca un turno?", ayuda: "", unidad: "min", min: 5, max: 240, paso: 5 },
      { key: "cupo", pregunta: "¿Cuántos turnos podés atender a la vez?", ayuda: "", unidad: "turnos", min: 1, max: 50 },
      { key: "anticipacion_horas", pregunta: "¿Con cuántas horas de anticipación se puede pedir?", ayuda: "", unidad: "horas", min: 0, max: 168 },
      { key: "max_dias", pregunta: "¿Con cuántos días de adelanto aceptás turnos?", ayuda: "", unidad: "días", min: 1, max: 120 },
    ],
    preset: {
      modo_hora: "hora", intervalo_min: 30, duracion_min: 30, cupo: 1, anticipacion_horas: 2, max_dias: 30, confirmacion: "manual",
      semana: dias([1, 2, 3, 4, 5], [{ desde: "09:00", hasta: "13:00" }, { desde: "15:00", hasta: "19:00" }]),
      servicios: [], campos: [],
    },
    consejos: ["Empezá simple y ajustá a medida que lo uses."],
  },
};
export const TIPO_ORDEN: TipoAgenda[] = ["peluqueria", "estetica", "consultorio", "restaurante", "reposteria", "cancha", "taller", "general"];

export function defaultTurnosConfig(tipo: TipoAgenda = "peluqueria", modo: TurnosConfig["modo"] = "off"): TurnosConfig {
  const t = TIPOS[tipo];
  const base: TurnosConfig = {
    modo, tipo, titulo: t.botonDefault, descripcion: "", whatsapp: "", modo_hora: "hora", intervalo_min: 30, duracion_min: 30,
    cupo: 1, anticipacion_horas: 2, max_dias: 30, confirmacion: "manual", pedir_personas: false, max_personas: 10,
    semana: dias([1, 2, 3, 4, 5], [{ desde: "09:00", hasta: "18:00" }]), bloqueos: [], servicios: [], campos: [], mensaje_confirmacion: "",
  };
  return { ...base, ...JSON.parse(JSON.stringify(t.preset)), modo, tipo, titulo: t.botonDefault };
}

const num = (v: unknown, d: number, min: number, max: number) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d;
};
const txt = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : "");

/** Completa y sanea una configuración que vino de la base (o de otra versión). */
export function mergeTurnosConfig(raw: unknown): TurnosConfig {
  const r: any = raw && typeof raw === "object" ? raw : {};
  const tipo: TipoAgenda = r.tipo in TIPOS ? r.tipo : "general";
  const d = defaultTurnosConfig(tipo, "off");
  const semana: Record<string, Franja[]> = {};
  for (let i = 0; i < 7; i++) {
    const f = Array.isArray(r.semana?.[String(i)]) ? r.semana[String(i)] : r.semana ? [] : d.semana[String(i)];
    semana[String(i)] = (f as any[]).filter((x) => /^\d\d:\d\d$/.test(x?.desde) && /^\d\d:\d\d$/.test(x?.hasta)).map((x) => ({ desde: x.desde, hasta: x.hasta }));
  }
  return {
    modo: r.modo === "agenda" || r.modo === "whatsapp" ? r.modo : "off",
    tipo,
    titulo: txt(r.titulo, 40) || d.titulo,
    descripcion: txt(r.descripcion, 300),
    whatsapp: txt(r.whatsapp, 30),
    modo_hora: r.modo_hora === "dia" ? "dia" : "hora",
    intervalo_min: num(r.intervalo_min, d.intervalo_min, 5, 240),
    duracion_min: num(r.duracion_min, d.duracion_min, 5, 480),
    cupo: num(r.cupo, d.cupo, 1, 100),
    anticipacion_horas: num(r.anticipacion_horas, d.anticipacion_horas, 0, 720),
    max_dias: num(r.max_dias, d.max_dias, 1, 120),
    confirmacion: r.confirmacion === "auto" ? "auto" : "manual",
    pedir_personas: Boolean(r.pedir_personas),
    max_personas: num(r.max_personas, d.max_personas, 1, 50),
    semana,
    bloqueos: Array.isArray(r.bloqueos) ? r.bloqueos.filter((x: unknown) => typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x)).slice(0, 400) : [],
    servicios: Array.isArray(r.servicios)
      ? r.servicios.slice(0, 30).map((s: any) => ({ id: txt(s?.id, 20) || crearId(), nombre: txt(s?.nombre, 80), duracion_min: num(s?.duracion_min, 30, 0, 480), precio: txt(s?.precio, 30) }))
      : [],
    campos: Array.isArray(r.campos)
      ? r.campos.slice(0, 10).map((c: any) => ({
          id: txt(c?.id, 20) || crearId(), label: txt(c?.label, 100),
          tipo: ["text", "textarea", "number", "select"].includes(c?.tipo) ? c.tipo : "text", requerido: Boolean(c?.requerido),
          opciones: Array.isArray(c?.opciones) ? c.opciones.slice(0, 12).map((o: unknown) => txt(o, 60)).filter(Boolean) : [],
        }))
      : [],
    mensaje_confirmacion: txt(r.mensaje_confirmacion, 300),
  };
}

/** Qué falta para que la agenda funcione (lista vacía = todo bien). */
export function problemasConfig(c: TurnosConfig): string[] {
  const p: string[] = [];
  if (c.modo !== "agenda") return p;
  if (!Object.values(c.semana).some((f) => f.length)) p.push("Marcá al menos un día de atención.");
  for (const [d, fr] of Object.entries(c.semana))
    for (const f of fr) if (minutos(f.desde) >= minutos(f.hasta)) p.push(`${NOMBRE_DIA[Number(d)]}: el horario de cierre tiene que ser después del de apertura.`);
  if (c.servicios.some((s) => !s.nombre.trim())) p.push("Completá el nombre de todos los servicios.");
  if (c.campos.some((x) => !x.label.trim())) p.push("Completá el texto de todas las preguntas extra.");
  if (c.campos.some((x) => x.tipo === "select" && x.opciones.length < 2)) p.push("Las preguntas con opciones necesitan al menos 2 opciones.");
  return p;
}

// ---------- fechas y horarios ----------
export const NOMBRE_DIA = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const NOMBRE_MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export function minutos(hm: string) {
  const [h, m] = hm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}
export function hm(mins: number) {
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}
export const horaCorta = (h: string | null) => (h ? h.slice(0, 5) : "");

const partes = (ymd: string) => ymd.split("-").map(Number) as [number, number, number];
export function sumarDias(ymd: string, n: number) {
  const [y, m, d] = partes(ymd);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
}
export function diaSemana(ymd: string) {
  const [y, m, d] = partes(ymd);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
const sello = (ymd: string, mins: number) => {
  const [y, m, d] = partes(ymd);
  return Date.UTC(y, m - 1, d) / 60000 + mins;
};

/** Fecha y hora actuales en Argentina, sin depender de la zona del celular. */
export function ahoraAR(now = new Date()) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  const h = Number(p["hour"]) % 24;
  return { fecha: `${p["year"]}-${p["month"]}-${p["day"]}`, minutos: h * 60 + Number(p["minute"]) };
}

export function fechaLarga(ymd: string) {
  const [y, m, d] = partes(ymd);
  return `${NOMBRE_DIA[diaSemana(ymd)]} ${d} de ${NOMBRE_MES[m - 1]}${y !== new Date().getFullYear() ? ` de ${y}` : ""}`;
}
export const fechaCorta = (ymd: string) => {
  const [, m, d] = partes(ymd);
  return `${d}/${String(m).padStart(2, "0")}`;
};

export function duracionDe(c: TurnosConfig, servicioId?: string) {
  const s = c.servicios.find((x) => x.id === servicioId);
  return Math.max(5, s && s.duracion_min > 0 ? s.duracion_min : c.duracion_min);
}

const contar = (ocupados: Ocupado[], fecha: string, ini?: number, dur?: number) =>
  ocupados.filter((o) => {
    if (o.fecha !== fecha) return false;
    if (ini === undefined) return true;
    if (!o.hora) return false;
    const s = minutos(o.hora);
    return s < ini + (dur || 0) && s + o.duracion_min > ini;
  }).length;

/** Horarios libres ("HH:MM") de un día para un servicio de `dur` minutos. */
export function horariosLibres(c: TurnosConfig, fecha: string, dur: number, ocupados: Ocupado[], ahora = ahoraAR()): string[] {
  if (c.bloqueos.includes(fecha)) return [];
  const out: string[] = [];
  const limite = sello(ahora.fecha, ahora.minutos) + c.anticipacion_horas * 60;
  for (const f of c.semana[String(diaSemana(fecha))] || []) {
    const desde = minutos(f.desde), hasta = minutos(f.hasta);
    for (let s = desde; s + dur <= hasta; s += c.intervalo_min) {
      if (sello(fecha, s) < limite) continue;
      if (contar(ocupados, fecha, s, dur) >= c.cupo) continue;
      out.push(hm(s));
    }
  }
  return out;
}

/** Días que se pueden elegir (con lugar disponible). */
export function fechasDisponibles(c: TurnosConfig, dur: number, ocupados: Ocupado[], ahora = ahoraAR()): string[] {
  const out: string[] = [];
  for (let i = 0; i <= c.max_dias; i++) {
    const fecha = sumarDias(ahora.fecha, i);
    if (c.bloqueos.includes(fecha) || !(c.semana[String(diaSemana(fecha))] || []).length) continue;
    if (c.modo_hora === "dia") {
      const limiteDia = Math.floor((sello(ahora.fecha, ahora.minutos) + c.anticipacion_horas * 60) / 1440);
      if (sello(fecha, 0) / 1440 < limiteDia) continue;
      if (contar(ocupados, fecha) >= c.cupo) continue;
      out.push(fecha);
    } else if (horariosLibres(c, fecha, dur, ocupados, ahora).length) out.push(fecha);
  }
  return out;
}

export function franjaTexto(c: TurnosConfig, fecha: string) {
  const f = c.semana[String(diaSemana(fecha))] || [];
  return f.map((x) => `${x.desde} a ${x.hasta}`).join(" y ");
}

export function mensajeTurno(opts: { local: string; c: TurnosConfig; nombre: string; fecha: string; hora?: string | null; servicio?: string | null; personas?: number | null }) {
  const t = TIPOS[opts.c.tipo];
  const cuando = opts.hora ? `${fechaLarga(opts.fecha)} a las ${horaCorta(opts.hora)}` : fechaLarga(opts.fecha);
  return `Hola ${opts.local}! Soy ${opts.nombre}. Acabo de pedir ${t.palabra === "reserva" ? "una reserva" : `un ${t.palabra}`} para el ${cuando}${opts.servicio ? ` (${opts.servicio})` : ""}${opts.personas ? ` para ${opts.personas} persona${opts.personas > 1 ? "s" : ""}` : ""}. ¿Me lo confirman? Gracias!`;
}
