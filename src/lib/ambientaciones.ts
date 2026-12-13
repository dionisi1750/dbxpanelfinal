// Ambientaciones por fecha: decoración liviana que se suma al diseño sin cambiar sus colores.
export interface Ambientacion {
  id: string;
  nombre: string;
  emojis: string[];
  saludo: string;
  /** Rango sugerido (mes-día), se puede cambiar */
  desde: string;
  hasta: string;
}

export const AMBIENTACIONES: Ambientacion[] = [
  { id: "navidad", nombre: "Navidad", emojis: ["🎄", "❄️", "⭐", "🎁"], saludo: "¡Felices Fiestas!", desde: "12-01", hasta: "12-26" },
  { id: "ano_nuevo", nombre: "Año Nuevo", emojis: ["🎆", "🥂", "✨", "🎉"], saludo: "¡Feliz Año Nuevo!", desde: "12-27", hasta: "01-06" },
  { id: "san_valentin", nombre: "San Valentín", emojis: ["💘", "❤️", "🌹", "💌"], saludo: "Feliz San Valentín", desde: "02-07", hasta: "02-14" },
  { id: "carnaval", nombre: "Carnaval", emojis: ["🎭", "🎊", "🎉", "🥳"], saludo: "¡Feliz Carnaval!", desde: "02-10", hasta: "02-25" },
  { id: "pascuas", nombre: "Pascuas", emojis: ["🐰", "🥚", "🌷", "🐣"], saludo: "¡Felices Pascuas!", desde: "03-25", hasta: "04-10" },
  { id: "mayo_25", nombre: "25 de Mayo", emojis: ["🇦🇷", "☀️", "💙", "🤍"], saludo: "¡Viva la Patria!", desde: "05-18", hasta: "05-25" },
  { id: "dia_padre", nombre: "Día del Padre", emojis: ["👔", "🧔", "🏆", "💙"], saludo: "¡Feliz Día del Padre!", desde: "06-10", hasta: "06-21" },
  { id: "julio_9", nombre: "9 de Julio", emojis: ["🇦🇷", "☀️", "💙", "🤍"], saludo: "¡Feliz Día de la Independencia!", desde: "07-02", hasta: "07-09" },
  { id: "dia_amigo", nombre: "Día del Amigo", emojis: ["🤝", "💛", "🎈", "✨"], saludo: "¡Feliz Día del Amigo!", desde: "07-14", hasta: "07-20" },
  { id: "dia_nino", nombre: "Día de las Infancias", emojis: ["🎈", "🧸", "🎨", "🍭"], saludo: "¡Feliz Día de las Infancias!", desde: "08-10", hasta: "08-18" },
  { id: "dia_madre", nombre: "Día de la Madre", emojis: ["🌸", "💐", "💖", "🌷"], saludo: "¡Feliz Día de la Madre!", desde: "10-10", hasta: "10-19" },
  { id: "halloween", nombre: "Halloween", emojis: ["🎃", "👻", "🦇", "🕸️"], saludo: "¡Feliz Halloween!", desde: "10-24", hasta: "10-31" },
];

export const ambientacionPorId = (id: string) => AMBIENTACIONES.find((a) => a.id === id);

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Fecha de hoy en Argentina (YYYY-MM-DD) */
export function hoyArgentina(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(now);
}

/** Próximo rango sugerido para una ambientación, con año incluido */
export function rangoSugerido(id: string, now = new Date()) {
  const a = ambientacionPorId(id);
  if (!a) return { desde: "", hasta: "" };
  const today = hoyArgentina(now);
  const year = Number(today.slice(0, 4));
  const build = (y: number) => {
    const [dm, dd] = a.desde.split("-").map(Number);
    const [hm, hd] = a.hasta.split("-").map(Number);
    const desde = new Date(y, (dm ?? 1) - 1, dd ?? 1);
    const hastaYear = (hm ?? 1) < (dm ?? 1) ? y + 1 : y;
    const hasta = new Date(hastaYear, (hm ?? 1) - 1, hd ?? 1);
    return { desde: iso(desde), hasta: iso(hasta) };
  };
  const current = build(year);
  if (current.hasta >= today) return current;
  return build(year + 1);
}

export interface AmbientacionConfig { tipo: string; activa: boolean; mensaje: string; desde: string; hasta: string }

/** ¿Hay que mostrar la ambientación hoy? Sin fechas, queda activa mientras esté encendida. */
export function ambientacionVisible(cfg: AmbientacionConfig, now = new Date()) {
  if (!cfg.activa || !ambientacionPorId(cfg.tipo)) return false;
  if (!cfg.desde || !cfg.hasta) return true;
  const today = hoyArgentina(now);
  return today >= cfg.desde && today <= cfg.hasta;
}
