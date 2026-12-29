export type Role = "admin" | "editor" | "cliente";
export interface Usuario {
  id: string;
  email: string;
  role: Role;
}
export interface Miembro extends Usuario {
  created_at: string;
}
export interface BotonExtra {
  texto: string;
  link: string;
  icono: string;
}
export interface ConfigVisual {
  acento: string;
  tema: "claro" | "oscuro" | "automatico";
  estilo_botones: string;
  fondo: { tipo: "color" | "degradado" | "imagen" | "patron"; valor: string; colores: string[]; angulo: number; overlay: number; blur: number };
  plantilla: string;
  colores: { texto: string; tarjeta: string };
  fuente: string; radio: number; ancho: number; alineacion: "centrado" | "izquierda";
  disposicion: "lista" | "grilla";
  orden_secciones: string[]; secciones_ocultas: string[];
  efectos: { entrada: boolean; microinteracciones: boolean; haptica: boolean; orbita: boolean; abierto: boolean; contacto: boolean; compartir: boolean };
  galeria_fotos: string[]; video_url: string; carta_url: string;
  faq: { pregunta: string; respuesta: string }[];
  promo: { activo: boolean; texto: string; link: string; vence: string };
  horarios_semana: { dia: number; turnos: { desde: string; hasta: string }[] }[];
  texto_boton_resena: string;
  marca?: { titulo?: string; favicon?: string };
  textos?: Record<string, string>;
  separacion?: number;
  orden_redes?: string[];
  logo: { forma: "diseno" | "circulo" | "redondeado" | "libre"; tam: number; borde: boolean };
  ambientacion: { tipo: string; activa: boolean; mensaje: string; desde: string; hasta: string; efecto?: string; intensidad?: string; toque?: boolean; sorpresa?: string };
}
export interface Local {
  id: string;
  owner_id: string;
  nombre: string;
  slug: string;
  modulo: 1 | 2;
  logo_url: string;
  review_url: string;
  place_id: string;
  instagram: string;
  whatsapp: string;
  whatsapp_msg: string;
  facebook: string;
  tiktok: string;
  web: string;
  telefono: string;
  maps_url: string;
  horarios: string;
  mensaje_bienvenida: string;
  botones_extra: BotonExtra[];
  diseno: string;
  config_visual: ConfigVisual;
  activo: boolean;
  created_at: string;
  updated_at: string;
  escaneos_total: number;
}
export type LocalInput = Omit<
  Local,
  "id" | "owner_id" | "created_at" | "updated_at" | "escaneos_total"
>;
export interface Stats {
  total: number;
  last30Days: number;
  porDia: { fecha: string; cantidad: number }[];
}

export interface Plantilla { id: string; nombre: string; rubro: string; sistema: boolean; config_visual: ConfigVisual }
export interface QREstilo { color: string; fondo: string; modulos: "square" | "rounded" | "dots"; esquinas: "square" | "dot" | "extra-rounded"; logo_url: string; marco_texto: string; sin_asignar?: boolean }
export interface QR { id: string; owner_id: string; nombre: string; slug: string; tipo: "url" | "local"; destino_url: string; local_id: string; estilo: QREstilo; activo: boolean; created_at: string; updated_at: string; escaneos_total: number }
export type QRInput = Omit<QR, "id" | "owner_id" | "created_at" | "updated_at" | "escaneos_total">;

export type AccesoEstado = "pendiente" | "aprobado" | "rechazado" | "suspendido";
export interface AccesoCliente {
  id: string;
  local_id: string;
  local_nombre: string;
  local_slug: string;
  user_id: string;
  email: string;
  rol: "principal" | "colaborador";
  estado: AccesoEstado;
  nota: string;
  created_at: string;
  resuelto_at: string;
}
export interface MiAcceso { local_id: string; nombre: string; slug: string; estado: AccesoEstado; rol: "principal" | "colaborador" }
export interface EditEstado { existe: boolean; reclamado: boolean; nombre: string }
export interface Colaborador { id: string; user_id: string; email: string; rol: "principal" | "colaborador"; estado: AccesoEstado; created_at: string }
export interface Auditoria { id: number; created_at: string; user_id: string; email: string; local_id: string; local_nombre: string; accion: string; detalle: Record<string, unknown> }
