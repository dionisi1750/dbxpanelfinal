/* eslint-disable @typescript-eslint/no-explicit-any */
// Capa de datos de Digital Business X, conectada a Supabase.
// Las pantallas solo importan funciones de este archivo; ninguna habla con Supabase directo.
import type { PostgrestError } from "@supabase/supabase-js";
import { ensureSupabase, supabase } from "./supabase";
import { normalizeWhatsapp } from "./whatsapp";
import {
  SECTION_KEYS,
  builtinPlantillas,
  defaultVisual,
  emptyQR,
  validateLocal,
  validateQR,
} from "./defaults";
import type {
  ConfigVisual,
  AccesoCliente,
  AccesoEstado,
  Auditoria,
  Colaborador,
  EditEstado,
  Local,
  LocalInput,
  Miembro,
  MiAcceso,
  Plantilla,
  QR,
  QRInput,
  Role,
  Stats,
  Usuario,
} from "./types";

export {
  slugify,
  defaultVisual,
  emptyLocal,
  emptyQR,
  neutralReviewText,
  isYoutubeURL,
  presetVisual,
} from "./defaults";

const BUCKET = "logos";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- utilidades ----------
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const isObj = (v: unknown): v is Record<string, any> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function fail(error: PostgrestError | { message?: string; code?: string } | null, fallback: string): never {
  const code = error && "code" in error ? error.code : undefined;
  const message = error?.message ?? "";
  if (code === "23505") throw new Error("Ese enlace ya está en uso.");
  if (code === "42501" || /row-level security|permission denied/i.test(message))
    throw new Error("No tenés permiso para hacer esto.");
  if (/failed to fetch|networkerror|load failed/i.test(message))
    throw new Error("No pudimos conectarnos. Revisá tu conexión y volvé a intentar.");
  throw new Error(fallback);
}

async function requireUser() {
  ensureSupabase();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error("Iniciá sesión para continuar.");
  return session.user;
}

async function roleOf(userId: string): Promise<Role> {
  const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
  if (data?.role === "admin") return "admin";
  return data?.role === "cliente" ? "cliente" : "editor";
}

async function viewerIsLoggedIn() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return Boolean(session);
}

// ---------- conversión fila <-> modelo ----------
function mergeVisual(raw: unknown): ConfigVisual {
  const d = defaultVisual();
  const r: any = isObj(raw) ? raw : {};
  const part = (key: string) => (isObj(r[key]) ? r[key] : {});
  const order: string[] = (Array.isArray(r["orden_secciones"]) ? r["orden_secciones"] : d.orden_secciones).filter(
    (k: string) => SECTION_KEYS.includes(k),
  );
  for (const key of SECTION_KEYS) if (!order.includes(key)) order.push(key);
  const colores =
    Array.isArray(r["fondo"]?.colores) && r["fondo"].colores.length >= 2 ? r["fondo"].colores : d.fondo.colores;
  return {
    ...d,
    ...r,
    fondo: { ...d.fondo, ...part("fondo"), colores },
    colores: { ...d.colores, ...part("colores") },
    efectos: { ...d.efectos, ...part("efectos") },
    promo: { ...d.promo, ...part("promo") },
    orden_secciones: order,
    secciones_ocultas: Array.isArray(r["secciones_ocultas"]) ? r["secciones_ocultas"] : [],
    galeria_fotos: Array.isArray(r["galeria_fotos"]) ? r["galeria_fotos"] : [],
    faq: Array.isArray(r["faq"]) ? r["faq"] : [],
    horarios_semana:
      Array.isArray(r["horarios_semana"]) && r["horarios_semana"].length === 7
        ? r["horarios_semana"]
        : d.horarios_semana,
    texto_boton_resena: str(r["texto_boton_resena"]) || d.texto_boton_resena,
    logo: { ...d.logo, ...part("logo") },
    ambientacion: { ...d.ambientacion, ...part("ambientacion") },
  };
}

function toLocal(row: any): Local {
  return {
    id: row.id,
    owner_id: row.owner_id,
    nombre: str(row.nombre),
    slug: str(row.slug),
    modulo: row.modulo === 1 ? 1 : 2,
    logo_url: str(row.logo_url),
    review_url: str(row.review_url),
    place_id: str(row.place_id),
    instagram: str(row.instagram),
    whatsapp: str(row.whatsapp),
    whatsapp_msg: str(row.whatsapp_msg),
    facebook: str(row.facebook),
    tiktok: str(row.tiktok),
    web: str(row.web),
    telefono: str(row.telefono),
    maps_url: str(row.maps_url),
    horarios: str(row.horarios),
    mensaje_bienvenida: str(row.mensaje_bienvenida),
    botones_extra: Array.isArray(row.botones_extra) ? row.botones_extra : [],
    diseno: str(row.diseno) || "minimalista",
    config_visual: mergeVisual(row.config_visual),
    activo: row.activo !== false,
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
    escaneos_total: Number(row.escaneos_total ?? 0),
  };
}

function localPayload(d: LocalInput) {
  return {
    nombre: d.nombre.trim(),
    slug: d.slug,
    modulo: d.modulo,
    logo_url: d.logo_url,
    review_url: d.review_url,
    place_id: d.place_id,
    instagram: d.instagram,
    whatsapp: normalizeWhatsapp(d.whatsapp).digits,
    whatsapp_msg: d.whatsapp_msg,
    facebook: d.facebook,
    tiktok: d.tiktok,
    web: d.web,
    telefono: d.telefono,
    maps_url: d.maps_url,
    horarios: d.horarios,
    mensaje_bienvenida: d.mensaje_bienvenida,
    botones_extra: d.botones_extra,
    diseno: d.diseno,
    config_visual: d.config_visual,
    activo: d.activo,
  };
}

function toQR(row: any): QR {
  return {
    id: row.id,
    owner_id: row.owner_id,
    nombre: str(row.nombre),
    slug: str(row.slug),
    tipo: row.tipo === "local" ? "local" : "url",
    destino_url: isObj(row.estilo) && row.estilo["sin_asignar"] === true ? "" : str(row.destino_url),
    local_id: str(row.local_id),
    estilo: { ...emptyQR().estilo, ...(isObj(row.estilo) ? row.estilo : {}) },
    activo: row.activo !== false,
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
    escaneos_total: Number(row.escaneos_total ?? 0),
  };
}

// ---------- sesión ----------
export async function signIn(email: string, password: string): Promise<Usuario> {
  ensureSupabase();
  if (!EMAIL.test(email) || password.length < 6)
    throw new Error("Ingresá un email válido y una contraseña de al menos 6 caracteres.");
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error || !data.user) {
    if (/invalid|credentials/i.test(error?.message ?? "")) throw new Error("Email o contraseña incorrectos.");
    fail(error, "No pudimos iniciar sesión. Volvé a intentar.");
  }
  return { id: data.user.id, email: data.user.email ?? email, role: await roleOf(data.user.id) };
}

export async function signOut(): Promise<void> {
  ensureSupabase();
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error("No pudimos cerrar la sesión.");
}

export async function getSession(): Promise<Usuario | null> {
  ensureSupabase();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;
  return { id: session.user.id, email: session.user.email ?? "", role: await roleOf(session.user.id) };
}

export async function getCurrentUser(): Promise<Usuario | null> {
  return getSession();
}

/** Espera a que Supabase procese el enlace de invitación o de recuperación. */
export async function waitForAuthSession(timeoutMs = 4000): Promise<boolean> {
  ensureSupabase();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session) return true;
  return new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => {
      sub.data.subscription.unsubscribe();
      resolve(false);
    }, timeoutMs);
    const sub = supabase.auth.onAuthStateChange((_event, next) => {
      if (next) {
        clearTimeout(timer);
        sub.data.subscription.unsubscribe();
        resolve(true);
      }
    });
  });
}

export async function updatePassword(password: string): Promise<void> {
  await requireUser();
  if (password.length < 8) throw new Error("La contraseña debe tener al menos 8 caracteres.");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (/same|different/i.test(error.message)) throw new Error("Elegí una contraseña distinta a la anterior.");
    throw new Error("No pudimos guardar tu contraseña. Volvé a intentar.");
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  ensureSupabase();
  if (!EMAIL.test(email)) throw new Error("Ingresá un email válido.");
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/activar`,
  });
  if (error && /rate|seconds|limit/i.test(error.message))
    throw new Error("Pediste varios enlaces seguidos. Esperá unos minutos y volvé a intentar.");
  // Por seguridad, no revelamos si el email existe o no.
}

// ---------- locales ----------
export async function listLocales(): Promise<Local[]> {
  await requireUser();
  const { data, error } = await supabase
    .from("locales_con_stats")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) fail(error, "No pudimos cargar tus locales.");
  return (data ?? []).map(toLocal);
}

export async function getLocal(id: string): Promise<Local> {
  await requireUser();
  const { data, error } = await supabase.from("locales_con_stats").select("*").eq("id", id).maybeSingle();
  if (error) fail(error, "No pudimos cargar este local.");
  if (!data) throw new Error("No encontramos este local.");
  return toLocal(data);
}

/** Pública: solo devuelve locales activos. */
export async function getLocalBySlug(slug: string): Promise<Local | null> {
  ensureSupabase();
  const { data, error } = await supabase
    .from("locales")
    .select("*")
    .eq("slug", slug)
    .eq("activo", true)
    .maybeSingle();
  if (error) fail(error, "No pudimos cargar esta página. Volvé a intentar.");
  return data ? toLocal(data) : null;
}

export async function createLocal(data: LocalInput): Promise<Local> {
  validateLocal(data);
  const user = await requireUser();
  const { data: row, error } = await supabase
    .from("locales")
    .insert({ ...localPayload(data), owner_id: user.id })
    .select("*")
    .single();
  if (error) fail(error, "No pudimos guardar el local.");
  return toLocal(row);
}

export async function updateLocal(id: string, data: LocalInput): Promise<Local> {
  validateLocal(data);
  await requireUser();
  const { data: row, error } = await supabase
    .from("locales")
    .update(localPayload(data))
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) fail(error, "No pudimos guardar los cambios.");
  if (!row) throw new Error("No encontramos este local o no tenés permiso para editarlo.");
  return toLocal(row);
}

export async function deleteLocal(id: string): Promise<void> {
  await requireUser();
  const { data, error } = await supabase.from("locales").delete().eq("id", id).select("id");
  if (error) fail(error, "No pudimos eliminar el local.");
  if (!data?.length) throw new Error("No encontramos este local o no tenés permiso para eliminarlo.");
}

export async function duplicateLocal(id: string): Promise<Local> {
  const original = await getLocal(id);
  let suffix = 1;
  let slug = `${original.slug}-copia`;
  while (!(await isSlugAvailable(slug))) slug = `${original.slug}-copia-${++suffix}`;
  return createLocal({ ...original, nombre: `${original.nombre} (copia)`, slug });
}

export async function isSlugAvailable(slug: string): Promise<boolean> {
  await requireUser();
  const { data, error } = await supabase.rpc("slug_disponible", { _slug: slug });
  if (error) fail(error, "No pudimos verificar el enlace.");
  return data === true;
}

// ---------- archivos ----------
const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
};

async function upload(file: File, kind: "image" | "pdf"): Promise<string> {
  const user = await requireUser();
  if (kind === "image") {
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type))
      throw new Error("Elegí una imagen PNG, JPG, WebP o GIF.");
    if (file.size > 5 * 1024 * 1024) throw new Error("La imagen no puede superar los 5 MB.");
  } else {
    if (file.type !== "application/pdf") throw new Error("Elegí un archivo PDF.");
    if (file.size > 10 * 1024 * 1024) throw new Error("El PDF no puede superar los 10 MB.");
  }
  const path = `${user.id}/${crypto.randomUUID()}.${EXTENSIONS[file.type] ?? "bin"}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw new Error("No pudimos subir el archivo. Volvé a intentar.");
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

export const uploadLogo = (file: File) => upload(file, "image");
export const uploadBackground = (file: File) => upload(file, "image");
export const uploadImage = (file: File) => upload(file, "image");
export const uploadCarta = (file: File) => upload(file, "pdf");

// ---------- escaneos y estadísticas ----------
/** Pública: datos mínimos para elegir la mini página al activar una placa. */
export async function listLocalesPublicos(): Promise<{ id: string; nombre: string }[]> {
  ensureSupabase();
  const { data, error } = await supabase.from("locales").select("id,nombre").eq("activo", true).order("nombre");
  if (error) fail(error, "No pudimos cargar los locales.");
  return (data ?? []).map((l: any) => ({ id: str(l.id), nombre: str(l.nombre) }));
}

/** Pública: activa una placa sin cuenta, con el código de activación. */
export async function activarPlacaPublica(slug: string, codigo: string, destino: { url: string } | { localId: string }): Promise<void> {
  ensureSupabase();
  const { data, error } = await supabase.rpc("activar_qr_publico", {
    _slug: slug,
    _codigo: codigo,
    _destino_url: "url" in destino ? destino.url : null,
    _local_id: "localId" in destino ? destino.localId : null,
  });
  if (error) fail(error, "No pudimos activar la placa. Volvé a intentar.");
  if (data === "ok") return;
  const mensajes: Record<string, string> = {
    codigo_invalido: "El código no es correcto.",
    bloqueado: "Demasiados intentos. Probá de nuevo en 15 minutos.",
    url_invalida: "Revisá el enlace, no parece válido.",
    local_invalido: "Ese local no está disponible.",
    no_disponible: "Esta placa ya fue activada o no existe.",
  };
  throw new Error(mensajes[str(data)] ?? "No pudimos activar la placa.");
}

/** Pública. No cuenta las visitas de quien tiene sesión iniciada (pruebas del propio equipo). */
export async function registerScan(localId: string): Promise<void> {
  ensureSupabase();
  if (await viewerIsLoggedIn()) return;
  await supabase.from("escaneos").insert({ local_id: localId, user_agent: navigator.userAgent.slice(0, 200) });
}

async function buildStats(
  table: "escaneos" | "qr_escaneos",
  fn: "stats_escaneos" | "stats_qr",
  column: "local_id" | "qr_id",
  fnArg: "_local_id" | "_qr_id",
  id?: string,
): Promise<Stats> {
  await requireUser();
  let count = supabase.from(table).select("id", { count: "exact", head: true });
  if (id) count = count.eq(column, id);
  const [total, days] = await Promise.all([count, supabase.rpc(fn, { [fnArg]: id ?? null })]);
  if (total.error || days.error) fail(total.error ?? days.error, "No pudimos cargar las estadísticas.");
  const porDia = ((days.data ?? []) as any[]).map((d) => ({
    fecha: String(d.fecha).slice(0, 10),
    cantidad: Number(d.cantidad ?? 0),
  }));
  return {
    total: total.count ?? 0,
    last30Days: porDia.reduce((sum, d) => sum + d.cantidad, 0),
    porDia,
  };
}

export const getStats = (localId?: string) =>
  buildStats("escaneos", "stats_escaneos", "local_id", "_local_id", localId);
export const getQRStats = (qrId?: string) => buildStats("qr_escaneos", "stats_qr", "qr_id", "_qr_id", qrId);

// ---------- equipo ----------
async function functionError(error: unknown): Promise<string> {
  const context = (error as { context?: Response } | null)?.context;
  if (context && typeof context.json === "function") {
    try {
      const body = await context.json();
      if (body && typeof body.error === "string") return body.error;
    } catch {
      /* sin cuerpo legible */
    }
  }
  return "No pudimos completar la acción. Volvé a intentar.";
}

export async function listTeam(): Promise<Miembro[]> {
  await requireUser();
  const { data, error } = await supabase.rpc("listar_equipo");
  if (error) {
    if (/No autorizado/i.test(error.message)) throw new Error("Solo un administrador puede gestionar el equipo.");
    fail(error, "No pudimos cargar el equipo.");
  }
  return ((data ?? []) as any[]).map((m) => ({
    id: m.id,
    email: str(m.email),
    role: m.role === "admin" ? "admin" : "editor",
    created_at: str(m.created_at),
  }));
}

export async function inviteMember(email: string, role: Role): Promise<Miembro> {
  await requireUser();
  if (!EMAIL.test(email)) throw new Error("Ingresá un email válido.");
  const { data, error } = await supabase.functions.invoke("team-admin", {
    body: { action: "invite", email, role, redirectTo: `${window.location.origin}/activar` },
  });
  if (error) throw new Error(await functionError(error));
  return {
    id: data.id,
    email: str(data.email),
    role: data.role === "admin" ? "admin" : "editor",
    created_at: str(data.created_at),
  };
}

export async function removeMember(userId: string): Promise<void> {
  const user = await requireUser();
  if (userId === user.id) throw new Error("No podés quitar tu propio acceso.");
  const { error } = await supabase.functions.invoke("team-admin", { body: { action: "remove", userId } });
  if (error) throw new Error(await functionError(error));
}

// ---------- plantillas de diseño ----------
export async function listPlantillas(): Promise<Plantilla[]> {
  await requireUser();
  const { data, error } = await supabase
    .from("plantillas_diseno")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) fail(error, "No pudimos cargar tus diseños.");
  const mine: Plantilla[] = (data ?? []).map((row: any) => ({
    id: row.id,
    nombre: str(row.nombre),
    rubro: "Mis diseños",
    sistema: false,
    config_visual: mergeVisual(row.config_visual),
  }));
  return [...builtinPlantillas, ...mine];
}

export async function createPlantilla(input: { nombre: string; config_visual: ConfigVisual }): Promise<Plantilla> {
  const user = await requireUser();
  const nombre = input.nombre.trim();
  if (!nombre) throw new Error("Ingresá el nombre de tu diseño.");
  const { data, error } = await supabase
    .from("plantillas_diseno")
    .insert({ nombre, config_visual: input.config_visual, owner_id: user.id })
    .select("*")
    .single();
  if (error) fail(error, "No pudimos guardar el diseño.");
  return { id: data.id, nombre, rubro: "Mis diseños", sistema: false, config_visual: mergeVisual(data.config_visual) };
}

export async function deletePlantilla(id: string): Promise<void> {
  await requireUser();
  if (builtinPlantillas.some((p) => p.id === id)) throw new Error("No podés borrar una plantilla del sistema.");
  const { data, error } = await supabase.from("plantillas_diseno").delete().eq("id", id).select("id");
  if (error) fail(error, "No pudimos eliminar el diseño.");
  if (!data?.length) throw new Error("No encontramos este diseño.");
}

// ---------- QR dinámicos ----------
function qrPayload(d: QRInput) {
  // Guardar desde el panel asigna la placa: se quita la marca "sin asignar".
  const { sin_asignar: _sinAsignar, ...estilo } = d.estilo;
  return {
    nombre: d.nombre.trim(),
    tipo: d.tipo,
    destino_url: d.tipo === "url" ? d.destino_url.trim() : null,
    local_id: d.local_id || null,
    estilo,
    activo: d.activo,
  };
}

export async function listQRs(): Promise<QR[]> {
  await requireUser();
  const { data, error } = await supabase.from("qr_con_stats").select("*").order("created_at", { ascending: false });
  if (error) fail(error, "No pudimos cargar tus QR.");
  return (data ?? []).map(toQR);
}

export async function getQR(id: string): Promise<QR> {
  await requireUser();
  const { data, error } = await supabase.from("qr_con_stats").select("*").eq("id", id).maybeSingle();
  if (error) fail(error, "No pudimos cargar este QR.");
  if (!data) throw new Error("No encontramos este QR.");
  return toQR(data);
}

export async function createQR(data: QRInput): Promise<QR> {
  validateQR(data);
  const user = await requireUser();
  const { data: row, error } = await supabase
    .from("qr_dinamicos")
    .insert({ ...qrPayload(data), slug: data.slug, owner_id: user.id })
    .select("*")
    .single();
  if (error) fail(error, "No pudimos guardar el QR.");
  return toQR(row);
}

/** El slug es permanente (está impreso en las tarjetas): solo cambian el destino y el diseño. */
export async function updateQR(id: string, data: QRInput): Promise<QR> {
  validateQR(data);
  await requireUser();
  const { data: row, error } = await supabase
    .from("qr_dinamicos")
    .update(qrPayload(data))
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) fail(error, "No pudimos guardar los cambios.");
  if (!row) throw new Error("No encontramos este QR o no tenés permiso para editarlo.");
  return toQR(row);
}

export async function deleteQR(id: string): Promise<void> {
  await requireUser();
  const { data, error } = await supabase.from("qr_dinamicos").delete().eq("id", id).select("id");
  if (error) fail(error, "No pudimos eliminar el QR.");
  if (!data?.length) throw new Error("No encontramos este QR o no tenés permiso para eliminarlo.");
}

export async function isQRSlugAvailable(slug: string): Promise<boolean> {
  await requireUser();
  const { data, error } = await supabase.rpc("qr_slug_disponible", { _slug: slug });
  if (error) fail(error, "No pudimos verificar el enlace.");
  return data === true;
}

export async function duplicateQR(id: string): Promise<QR> {
  const qr = await getQR(id);
  let suffix = 1;
  let slug = `${qr.slug}-copia`;
  while (!(await isQRSlugAvailable(slug))) slug = `${qr.slug}-copia-${++suffix}`;
  return createQR({ ...qr, nombre: `${qr.nombre} (copia)`, slug });
}

export interface QRResolved {
  id: string;
  /** "sin_asignar": placa impresa que todavía no tiene destino */
  kind: "url" | "local" | "sin_asignar";
  target: string;
}

/** Pública. Resuelve /q/:slug a su destino actual; null si no existe o está inactivo. */
export async function resolveQR(slug: string): Promise<QRResolved | null> {
  ensureSupabase();
  const { data, error } = await supabase
    .from("qr_dinamicos")
    .select("id,tipo,destino_url,estilo,locales(slug,activo)")
    .eq("slug", slug)
    .eq("activo", true)
    .maybeSingle();
  if (error) fail(error, "No pudimos abrir este enlace. Volvé a intentar.");
  if (!data) return null;
  const row: any = data;
  if (isObj(row.estilo) && row.estilo["sin_asignar"] === true) return { id: row.id, kind: "sin_asignar", target: "" };
  if (row.tipo === "local") {
    const local = Array.isArray(row.locales) ? row.locales[0] : row.locales;
    if (!local || local.activo === false || !str(local.slug)) return null;
    return { id: row.id, kind: "local", target: str(local.slug) };
  }
  const target = str(row.destino_url);
  return /^https?:\/\//i.test(target) ? { id: row.id, kind: "url", target } : null;
}

/** Pública. No cuenta las visitas de quien tiene sesión iniciada. */
export async function registerQRScan(qrId: string): Promise<void> {
  ensureSupabase();
  if (await viewerIsLoggedIn()) return;
  await supabase.from("qr_escaneos").insert({ qr_id: qrId, user_agent: navigator.userAgent.slice(0, 200) });
}

// ---------- panel del cliente (/:slug/edit) ----------
export async function editEstado(slug: string): Promise<EditEstado> {
  ensureSupabase();
  const { data, error } = await supabase.rpc("edit_estado", { _slug: slug });
  if (error) fail(error, "No pudimos cargar esta página. Volvé a intentar.");
  return {
    existe: data?.existe === true,
    reclamado: data?.reclamado === true,
    nombre: str(data?.nombre),
  };
}

export async function miAcceso(slug: string): Promise<MiAcceso | null> {
  await requireUser();
  const { data, error } = await supabase.rpc("mi_acceso", { _slug: slug });
  if (error) fail(error, "No pudimos verificar tu acceso.");
  if (!data) return null;
  return {
    local_id: data.local_id,
    nombre: str(data.nombre),
    slug: str(data.slug),
    estado: data.estado as AccesoEstado,
    rol: data.rol === "colaborador" ? "colaborador" : "principal",
  };
}

export async function misAccesos(): Promise<MiAcceso[]> {
  await requireUser();
  const { data, error } = await supabase.rpc("mis_accesos");
  if (error) fail(error, "No pudimos verificar tu acceso.");
  return ((data ?? []) as any[]).map((a) => ({
    local_id: a.local_id,
    nombre: str(a.nombre),
    slug: str(a.slug),
    estado: a.estado as AccesoEstado,
    rol: a.rol === "colaborador" ? "colaborador" : "principal",
  }));
}

export async function solicitarAccesoCliente(slug: string, email: string, password: string): Promise<void> {
  ensureSupabase();
  if (!EMAIL.test(email)) throw new Error("Ingresá un email válido.");
  if (password.length < 8) throw new Error("La contraseña debe tener al menos 8 caracteres.");
  const { error } = await supabase.functions.invoke("client-signup", { body: { slug, email, password } });
  if (error) throw new Error(await functionError(error));
}

/** El cliente solo puede cambiar datos de contacto y contenido; el diseño queda fuera. */
export async function clienteActualizarLocal(localId: string, patch: Record<string, unknown>): Promise<Local> {
  await requireUser();
  const { data, error } = await supabase.rpc("cliente_actualizar_local", { _local_id: localId, _patch: patch });
  if (error) {
    const msg = error.message ?? "";
    if (error.code === "P0001" && msg) throw new Error(msg);
    fail(error, "No pudimos guardar tus cambios.");
  }
  return toLocal({ ...data, escaneos_total: 0 });
}

export async function listColaboradores(localId: string): Promise<Colaborador[]> {
  await requireUser();
  const { data, error } = await supabase.rpc("listar_colaboradores", { _local_id: localId });
  if (error) fail(error, "No pudimos cargar a las personas de tu equipo.");
  return ((data ?? []) as any[]).map((c) => ({
    id: c.id,
    user_id: c.user_id,
    email: str(c.email),
    rol: c.rol === "colaborador" ? "colaborador" : "principal",
    estado: c.estado as AccesoEstado,
    created_at: str(c.created_at),
  }));
}

export async function invitarColaborador(localId: string, email: string): Promise<void> {
  await requireUser();
  if (!EMAIL.test(email)) throw new Error("Ingresá un email válido.");
  const { error } = await supabase.functions.invoke("client-team", {
    body: { action: "invite", localId, email, redirectTo: `${window.location.origin}/activar` },
  });
  if (error) throw new Error(await functionError(error));
}

export async function quitarColaborador(localId: string, accesoId: string): Promise<void> {
  await requireUser();
  const { error } = await supabase.functions.invoke("client-team", { body: { action: "remove", localId, accesoId } });
  if (error) throw new Error(await functionError(error));
}

// ---------- administración de clientes y actividad (solo admin) ----------
export async function listAccesos(): Promise<AccesoCliente[]> {
  await requireUser();
  const { data, error } = await supabase.rpc("listar_accesos");
  if (error) fail(error, "No pudimos cargar las solicitudes.");
  return ((data ?? []) as any[]).map((a) => ({
    id: a.id,
    local_id: a.local_id,
    local_nombre: str(a.local_nombre),
    local_slug: str(a.local_slug),
    user_id: a.user_id,
    email: str(a.email),
    rol: a.rol === "colaborador" ? "colaborador" : "principal",
    estado: a.estado as AccesoEstado,
    nota: str(a.nota),
    created_at: str(a.created_at),
    resuelto_at: str(a.resuelto_at),
  }));
}

export async function resolverAcceso(id: string, estado: AccesoEstado, nota = ""): Promise<void> {
  await requireUser();
  const { error } = await supabase.rpc("admin_resolver_acceso", { _id: id, _estado: estado, _nota: nota });
  if (error) fail(error, "No pudimos actualizar el acceso.");
}

export async function quitarAcceso(id: string): Promise<void> {
  await requireUser();
  const { error } = await supabase.rpc("admin_quitar_acceso", { _id: id });
  if (error) fail(error, "No pudimos eliminar el acceso.");
}

export async function listAuditoria(localId?: string, limit = 300): Promise<Auditoria[]> {
  await requireUser();
  let query = supabase.from("auditoria").select("*").order("created_at", { ascending: false }).limit(limit);
  if (localId) query = query.eq("local_id", localId);
  const { data, error } = await query;
  if (error) fail(error, "No pudimos cargar la actividad.");
  return ((data ?? []) as any[]).map((a) => ({
    id: Number(a.id),
    created_at: str(a.created_at),
    user_id: str(a.user_id),
    email: str(a.email),
    local_id: str(a.local_id),
    local_nombre: str(a.local_nombre),
    accion: str(a.accion),
    detalle: isObj(a.detalle) ? a.detalle : {},
  }));
}

/** Activa una placa sin asignar (solo admin). */
export async function activarQR(
  slug: string,
  destino: { tipo: "url"; url: string } | { tipo: "local"; localId: string },
): Promise<void> {
  await requireUser();
  if (destino.tipo === "url" && !/^https?:\/\//i.test(destino.url.trim()))
    throw new Error("El destino debe ser un enlace que empiece con https://");
  if (destino.tipo === "local" && !destino.localId) throw new Error("Elegí un local.");
  const { error } = await supabase.rpc("activar_qr", {
    _slug: slug,
    _tipo: destino.tipo,
    _destino_url: destino.tipo === "url" ? destino.url.trim() : null,
    _local_id: destino.tipo === "local" ? destino.localId : null,
  });
  if (error) {
    if (error.code === "P0001" && error.message) throw new Error(error.message);
    fail(error, "No pudimos activar el QR.");
  }
}

/** Vuelve a dejar una placa "sin activar" y borra su historial de escaneos (solo admin). */
export async function reiniciarQR(slug: string): Promise<void> {
  await requireUser();
  const { error } = await supabase.rpc("reiniciar_qr", { _slug: slug });
  if (error) {
    if (error.code === "P0001" && error.message) throw new Error(error.message);
    fail(error, "No pudimos reiniciar el QR.");
  }
}

// ---------- Agenda de turnos ----------
import { mergeTurnosConfig, type Ocupado, type Turno, type TurnoEstado, type TurnosConfig } from "./turnos";

function turnoError(error: { message?: string; code?: string } | null, fallback: string): never {
  const message = error?.message ?? "";
  // Los mensajes de las funciones de la base (P0001) ya están escritos para el cliente final.
  if (error?.code === "P0001" && message) throw new Error(message);
  return fail(error, fallback);
}

export async function getTurnosConfigPublica(slug: string): Promise<TurnosConfig | null> {
  const { data, error } = await supabase.rpc("turnos_config_publica", { _slug: slug });
  if (error) turnoError(error, "No pudimos cargar los turnos.");
  return isObj(data) ? mergeTurnosConfig(data) : null;
}

export async function getTurnosConfig(localId: string): Promise<TurnosConfig | null> {
  const { data, error } = await supabase.rpc("turnos_config_obtener", { _local_id: localId });
  if (error) turnoError(error, "No pudimos cargar la agenda.");
  return isObj(data) ? mergeTurnosConfig(data) : null;
}

export async function saveTurnosConfig(localId: string, config: TurnosConfig): Promise<void> {
  const { error } = await supabase.rpc("turnos_config_guardar", { _local_id: localId, _config: config });
  if (error) turnoError(error, "No pudimos guardar la agenda.");
}

export async function getTurnosOcupados(slug: string, desde: string, hasta: string): Promise<Ocupado[]> {
  const { data, error } = await supabase.rpc("turnos_ocupados", { _slug: slug, _desde: desde, _hasta: hasta });
  if (error) turnoError(error, "No pudimos ver los horarios libres.");
  return (Array.isArray(data) ? data : []) as Ocupado[];
}

export interface TurnoCreado { id: string; estado: TurnoEstado; fecha: string; hora: string | null; servicio: string | null; duracion_min: number }
export async function crearTurno(slug: string, datos: Record<string, unknown>): Promise<TurnoCreado> {
  const { data, error } = await supabase.rpc("turnos_crear", { _slug: slug, _datos: datos });
  if (error) turnoError(error, "No pudimos guardar tu turno. Volvé a intentar.");
  return data as TurnoCreado;
}

export async function listarTurnos(localId: string, desde: string, hasta: string): Promise<Turno[]> {
  const { data, error } = await supabase.rpc("turnos_listar", { _local_id: localId, _desde: desde, _hasta: hasta });
  if (error) turnoError(error, "No pudimos cargar los turnos.");
  return (Array.isArray(data) ? data : []) as Turno[];
}

export async function resumenTurnos(localId: string): Promise<{ pendientes: number; hoy: number; proximos: number }> {
  const { data, error } = await supabase.rpc("turnos_resumen", { _local_id: localId });
  if (error) turnoError(error, "No pudimos cargar el resumen.");
  const d = isObj(data) ? data : {};
  return { pendientes: Number(d["pendientes"]) || 0, hoy: Number(d["hoy"]) || 0, proximos: Number(d["proximos"]) || 0 };
}

export async function cambiarEstadoTurno(id: string, estado: TurnoEstado): Promise<void> {
  const { error } = await supabase.rpc("turnos_cambiar_estado", { _id: id, _estado: estado });
  if (error) turnoError(error, "No pudimos cambiar el estado del turno.");
}

export async function limpiarAuditoria(localNombre?: string): Promise<void> {
  await requireUser();
  const base = supabase.from("auditoria").delete();
  const { error } = await (localNombre ? base.eq("local_nombre", localNombre) : base.gt("id", 0));
  if (error) fail(error, "No pudimos limpiar el historial.");
}

// ---------- cartera de clientes (solo admin) ----------
export interface LocalAdmin { local_id: string; pagado_hasta: string | null; monto_mensual: number | null; notas: string }
export interface Pago { id: string; local_id: string; fecha: string; monto: number | null; nota: string }

export async function listLocalAdmin(): Promise<LocalAdmin[]> {
  await requireUser();
  const { data, error } = await supabase.from("local_admin").select("local_id,pagado_hasta,monto_mensual,notas");
  if (error) fail(error, "No pudimos cargar los datos de cobro.");
  return ((data ?? []) as any[]).map((r) => ({ local_id: r.local_id, pagado_hasta: r.pagado_hasta ?? null, monto_mensual: r.monto_mensual == null ? null : Number(r.monto_mensual), notas: str(r.notas) }));
}
export async function saveLocalAdmin(row: LocalAdmin): Promise<void> {
  await requireUser();
  const { error } = await supabase.from("local_admin").upsert({ ...row, updated_at: new Date().toISOString() });
  if (error) fail(error, "No pudimos guardar la ficha.");
}
export async function listPagos(localId: string): Promise<Pago[]> {
  await requireUser();
  const { data, error } = await supabase.from("pagos").select("id,local_id,fecha,monto,nota").eq("local_id", localId).order("fecha", { ascending: false }).limit(50);
  if (error) fail(error, "No pudimos cargar los pagos.");
  return ((data ?? []) as any[]).map((r) => ({ id: r.id, local_id: r.local_id, fecha: String(r.fecha).slice(0, 10), monto: r.monto == null ? null : Number(r.monto), nota: str(r.nota) }));
}
export async function addPago(localId: string, monto: number | null, nota: string): Promise<void> {
  await requireUser();
  const { error } = await supabase.from("pagos").insert({ local_id: localId, monto, nota });
  if (error) fail(error, "No pudimos registrar el pago.");
}
/** Copia de seguridad de la cartera: locales, cobros, pagos, accesos y actividad. */
export async function exportarCopia(): Promise<Record<string, unknown>> {
  await requireUser();
  const tabla = async (nombre: string, max = 10000) => {
    const { data, error } = await supabase.from(nombre).select("*").limit(max);
    if (error) fail(error, `No pudimos leer ${nombre}.`);
    return data ?? [];
  };
  const [locales, local_admin, pagos, local_accesos, auditoria] = await Promise.all([tabla("locales"), tabla("local_admin"), tabla("pagos"), tabla("local_accesos"), tabla("auditoria")]);
  return { generado: new Date().toISOString(), locales, local_admin, pagos, local_accesos, auditoria };
}
export async function listTodosPagos(): Promise<Pago[]> {
  await requireUser();
  const { data, error } = await supabase.from("pagos").select("id,local_id,fecha,monto,nota").order("fecha", { ascending: false }).limit(5000);
  if (error) fail(error, "No pudimos cargar los pagos.");
  return ((data ?? []) as any[]).map((r) => ({ id: r.id, local_id: r.local_id, fecha: String(r.fecha).slice(0, 10), monto: r.monto == null ? null : Number(r.monto), nota: str(r.nota) }));
}
