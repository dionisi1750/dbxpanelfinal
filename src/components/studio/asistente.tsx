import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, Check, MessageSquare, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { MiniPage } from "../mini-page";
import { Field, Toggle } from "./fields";
import * as api from "@/lib/api";
import { applyVisualDesign } from "@/lib/mini-utils";
import { enlace as url, redSocial as red } from "@/lib/acciones";
import { ABRIR_CHAT, Conversacion, Tipeo } from "./chat-ia";
import { supabase } from "@/lib/supabase";
import { extraerPaleta, type Paleta } from "@/lib/palette";
import { normalizeWhatsapp } from "@/lib/whatsapp";
import { AMBIENTES, MOVIMIENTOS, OBJETIVOS, RUBROS, generarDiseno, paletaSinLogo, type Funciones, type Respuestas, type Resultado } from "@/lib/asistente";
import type { ConfigVisual, LocalInput } from "@/lib/types";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const sinMovimiento = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const estilo = (i: number) => ({ "--i": i }) as CSSProperties;
type Opcion = { id: string; nombre: string; desc?: string };
const PREGUNTAS: { clave: keyof Omit<Respuestas, "variante" | "funciones">; titulo: string; ayuda: string; opciones: Opcion[] }[] = [
  { clave: "rubro", titulo: "¿A qué se dedica el local?", ayuda: "Cada rubro pide un estilo distinto.", opciones: RUBROS },
  { clave: "ambiente", titulo: "¿Qué ambiente querés transmitir?", ayuda: "Define colores, formas y tipografía.", opciones: AMBIENTES },
  { clave: "objetivo", titulo: "¿Qué querés que haga la gente al entrar?", ayuda: "Lo más importante va primero.", opciones: OBJETIVOS },
  { clave: "movimiento", titulo: "¿Cuánta animación querés?", ayuda: "La ajusto para que combine con el ambiente.", opciones: MOVIMIENTOS },
];
const PASO_DATOS = PREGUNTAS.length;
const PASO_LOGO = PREGUNTAS.length + 1;
const PASOS = PREGUNTAS.length + 2;

// ---------- datos del local ----------
interface DatosForm { whatsapp: string; telefono: string; instagram: string; tiktok: string; facebook: string; web: string; maps_url: string; horarios: string; review_url: string; carta_url: string; fotos: string[]; funciones: Funciones }
const datosDe = (f: LocalInput): DatosForm => ({
  whatsapp: f.whatsapp, telefono: f.telefono, instagram: f.instagram, tiktok: f.tiktok, facebook: f.facebook, web: f.web, maps_url: f.maps_url, horarios: f.horarios, review_url: f.review_url,
  carta_url: f.config_visual.carta_url, fotos: f.config_visual.galeria_fotos,
  funciones: { turnos: true, galeria: true, video: true, faq: true, compartir: f.config_visual.efectos.compartir, contacto: f.config_visual.efectos.contacto, abierto: f.config_visual.efectos.abierto },
});
const conDatos = (f: LocalInput, d: DatosForm): LocalInput => ({
  ...f, whatsapp: d.whatsapp.trim() ? normalizeWhatsapp(d.whatsapp).digits : "", telefono: d.telefono.trim(),
  instagram: red(d.instagram, "https://instagram.com/"), tiktok: red(d.tiktok, "https://tiktok.com/@"), facebook: red(d.facebook, "https://facebook.com/"),
  web: url(d.web), maps_url: url(d.maps_url), review_url: url(d.review_url), horarios: d.horarios.trim(),
  config_visual: { ...f.config_visual, carta_url: d.carta_url, galeria_fotos: d.fotos },
});

/** Junta el diseño elegido con los datos cargados: es lo que se ve en la vista previa y lo que se aplica. */
function componer(base: LocalInput, res: Resultado, v: ConfigVisual, logoUrl: string | null): LocalInput {
  const cv = applyVisualDesign(base.config_visual, v);
  return {
    ...base, ...(logoUrl ? { logo_url: logoUrl } : {}), diseno: res.plantilla, mensaje_bienvenida: res.bienvenida,
    config_visual: { ...cv, orden_secciones: v.orden_secciones, textos: v.textos, texto_boton_resena: v.texto_boton_resena, separacion: v.separacion, secciones_ocultas: v.secciones_ocultas, logo: v.logo, efectos: v.efectos },
  };
}

/** Algunos archivos llegan sin tipo de imagen (p. ej. SVG como texto): sin esto el navegador no los puede leer. */
async function comoImagen(b: Blob): Promise<Blob> {
  if (b.type.startsWith("image/")) return b;
  const inicio = await b.slice(0, 300).text();
  return new Blob([b], { type: inicio.includes("<svg") || inicio.includes("<?xml") ? "image/svg+xml" : "image/png" });
}
/** Intenta leer el logo por tres caminos: el almacenamiento propio, descarga directa y, si el sitio bloquea (CORS), el servidor. */
async function cargarLogo(src: string, localId?: string): Promise<Blob> {
  const ruta = /\/storage\/v1\/object\/public\/logos\/([^?#]+)/.exec(src)?.[1];
  if (ruta) {
    try { const { data } = await supabase.storage.from("logos").download(decodeURIComponent(ruta)); if (data) return comoImagen(data); } catch { /* sigue */ }
  }
  try { const r = await fetch(src, { cache: "reload", mode: "cors" }); if (r.ok) return comoImagen(await r.blob()); } catch { /* sigue */ }
  if (localId) {
    const { data } = await supabase.functions.invoke("interpretar-cambio", { body: { accion: "logo", local_id: localId } });
    if (data?.ok && typeof data.base64 === "string") {
      const bytes = Uint8Array.from(atob(data.base64), (c) => c.charCodeAt(0));
      return comoImagen(new Blob([bytes], { type: String(data.tipo) }));
    }
  }
  throw new Error("logo ilegible");
}

/**
 * Asistente guiado: pregunta lo justo, pide los datos del local, analiza el logo y arma un diseño completo
 * explicando cada decisión. Después permite pedir cambios escribiendo. `cliente` activa la versión más animada.
 */
export function Asistente({ form, onChange, cliente = false, localId }: { form: LocalInput; onChange: (v: LocalInput) => void; cliente?: boolean; localId?: string | undefined }) {
  const [abierto, setAbierto] = useState(false);
  const [paso, setPaso] = useState(0);
  const [resp, setResp] = useState<Partial<Respuestas>>({});
  const [datos, setDatos] = useState<DatosForm>(() => datosDe(form));
  const [subiendo, setSubiendo] = useState(false);
  const [fase, setFase] = useState<"preguntas" | "pensando" | "listo">("preguntas");
  const [lineas, setLineas] = useState<string[]>([]);
  const [actual, setActual] = useState("");
  const [total, setTotal] = useState(11);
  const [colores, setColores] = useState<string[]>([]);
  const [res, setRes] = useState<Resultado | null>(null);
  const [variante, setVariante] = useState(0);
  const [logoNuevo, setLogoNuevo] = useState<string | null>(null);
  const [falloLogo, setFalloLogo] = useState(false);
  const datosPaleta = useRef<{ paleta: Paleta; conLogo: boolean } | null>(null);
  const vivo = useRef(false);
  const autoLogo = useRef(false);
  const [trabajo, setTrabajo] = useState<LocalInput | null>(null);
  const [propuesta, setPropuesta] = useState<LocalInput | null>(null);
  const [vista, setVista] = useState<"chat" | "resumen" | "vista">("chat");

  const abrir = () => { vivo.current = true; setPaso(0); setResp({}); setDatos(datosDe(form)); setFase("preguntas"); setLineas([]); setActual(""); setColores([]); setRes(null); setVariante(0); setLogoNuevo(null); setFalloLogo(false); setTrabajo(null); setPropuesta(null); setVista("chat"); autoLogo.current = false; setAbierto(true); };
  const cerrar = () => { vivo.current = false; setAbierto(false); };
  const completas = (r: Partial<Respuestas>): r is Omit<Respuestas, "variante"> => Boolean(r.rubro && r.ambiente && r.objetivo && r.movimiento);
  const elegir = (clave: string, id: string) => { setResp((p) => ({ ...p, [clave]: id })); setPaso((n) => n + 1); };
  const setD = <K extends keyof DatosForm>(k: K, v: DatosForm[K]) => setDatos((d) => ({ ...d, [k]: v }));
  const setF = (k: keyof Funciones, v: boolean) => setDatos((d) => ({ ...d, funciones: { ...d.funciones, [k]: v } }));
  const formDatos = useMemo(() => conDatos(form, datos), [form, datos]);

  const subir = async (files: File[], tipo: "carta" | "fotos") => {
    if (!files.length) return;
    setSubiendo(true);
    try {
      if (tipo === "carta") setD("carta_url", await api.uploadCarta(files[0]!));
      else {
        if (files.length + datos.fotos.length > 8) throw new Error("Podés subir hasta 8 fotos.");
        const urls = await Promise.all(files.map(api.uploadImage));
        setD("fotos", [...datos.fotos, ...urls]);
      }
    } catch (e) { toast.error(e instanceof Error ? e.message : "No pudimos subir el archivo."); }
    finally { setSubiendo(false); }
  };

  const mostrar = (r: Resultado) => {
    const p = componer(formDatos, r, r.visual, null);
    setRes(r); setPropuesta(p); setTrabajo(p); setVista("chat"); setFase("listo");
  };
  const correr = async (src: Blob | null, v = 0) => {
    if (!completas(resp)) return;
    setFase("pensando"); setLineas([]); setActual(""); setColores([]);
    let conLogo = Boolean(src);
    let paleta: Paleta;
    try { paleta = src ? await extraerPaleta(src) : paletaSinLogo(resp.ambiente); }
    catch { toast.error("No pudimos leer ese logo. Sigo sin él."); paleta = paletaSinLogo(resp.ambiente); conLogo = false; }
    datosPaleta.current = { paleta, conLogo };
    const r = generarDiseno(paleta, { ...resp, variante: v, funciones: datos.funciones }, formDatos, conLogo);
    setTotal(r.pasos.length);
    const lento = cliente && v === 0 && !sinMovimiento();
    for (let i = 0; i < r.pasos.length; i++) {
      const p = r.pasos[i]!;
      if (lento) { setActual(p); await sleep(p.length * 18 + 380); } else await sleep(v === 0 ? 420 : 120);
      if (!vivo.current) return;
      setActual(""); setLineas((l) => [...l, p]);
      if (i === 2) setColores(r.colores);
    }
    await sleep(350);
    if (!vivo.current) return;
    setVariante(v); mostrar(r);
  };
  const analizarLogoCargado = async () => {
    try { await correr(await cargarLogo(form.logo_url, localId)); }
    catch { setFalloLogo(true); setFase("preguntas"); toast.error("No pude abrir el logo cargado desde acá. Subilo desde tu dispositivo o seguí sin logo."); }
  };
  useEffect(() => {
    if (paso < PASO_LOGO) autoLogo.current = false;
    if (abierto && fase === "preguntas" && paso >= PASO_LOGO && form.logo_url && !falloLogo && !autoLogo.current) { autoLogo.current = true; void analizarLogoCargado(); }
  });
  const subirLogo = async (f: File) => {
    if (!cliente) { void api.uploadImage(f).then(setLogoNuevo).catch(() => toast.error("El logo se analizó, pero no pudimos guardarlo en el local.")); }
    await correr(f);
  };
  const otraVariante = async () => {
    const dp = datosPaleta.current;
    if (!dp || !completas(resp)) return;
    setFase("pensando"); setLineas([]); setActual("Buscando otra combinación que también encaje…");
    await sleep(1100);
    if (!vivo.current) return;
    const v = variante + 1;
    setActual(""); setVariante(v); mostrar(generarDiseno(dp.paleta, { ...resp, variante: v, funciones: datos.funciones }, formDatos, dp.conLogo));
  };
  const aplicarWizard = () => {
    if (!trabajo) return;
    onChange({ ...trabajo, ...(!cliente && logoNuevo ? { logo_url: logoNuevo } : {}) });
    toast.success(cliente ? "¡Listo! Mirá cómo quedó en la vista previa y tocá «Guardar cambios» para publicarlo." : "Diseño aplicado. Si no te convence, usá «Deshacer» arriba.");
    cerrar();
  };

  const pregunta = PREGUNTAS[paso];
  const enDatos = fase === "preguntas" && paso === PASO_DATOS;
  const enLogo = fase === "preguntas" && paso >= PASO_LOGO;
  const pct = fase === "listo" ? 100 : Math.round((lineas.length / total) * 100);
  const titulo = fase === "listo" ? "Tu diseño está listo" : fase === "pensando" ? "Armando tu diseño…" : enLogo ? "Por último, el logo" : enDatos ? "Contame qué tiene tu local" : pregunta?.titulo;
  const ayuda = fase === "preguntas" ? (enLogo ? "De ahí saco los colores y veo cómo mostrarlo mejor." : enDatos ? "Todo es opcional: lo que no cargues no se muestra." : pregunta?.ayuda ?? "") : fase === "pensando" ? "Esto toma unos segundos." : `Para ${form.nombre}. Pedime cambios en el chat o mirá el resumen.`;
  const hayRedes = Boolean(datos.instagram || datos.tiktok || datos.facebook || datos.web);
  const waOk = !datos.whatsapp.trim() || normalizeWhatsapp(datos.whatsapp).ok;

  return (
    <>
      {cliente ? (
        <section className="ai-glow rounded-xl bg-surface p-6">
          <p className="eyebrow mb-2 flex items-center gap-2"><Sparkles className="size-3.5" />Nuevo · Asistente con IA</p>
          <h2 className="ai-shimmer font-display text-2xl font-semibold leading-tight">Tu asistente de diseño con IA</h2>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">Charlá con tu asistente: te hago unas preguntas, analizo tu logo y armo tu página completa. Después me pedís los cambios escribiendo, como en un chat.</p>
          <ul className="mt-4 grid gap-2 text-xs sm:grid-cols-2">
            {["Saca los colores de tu logo y lo adapta bien", "Completa tu página con tus redes, carta y horarios", "Ordena las tarjetas según lo que querés lograr", "Hacés cambios escribiendo, como en un chat"].map((t, i) => (
              <li key={t} className="ai-pop flex items-center gap-2" style={estilo(i)}><Check className="size-3.5 text-success" />{t}</li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button type="button" size="lg" onClick={abrir}><Sparkles />Hablar con el asistente</Button>
            <Button type="button" size="lg" variant="outline" onClick={() => window.dispatchEvent(new Event(ABRIR_CHAT))}><MessageSquare />Pedir un cambio</Button>
            <span className="text-[11px] text-muted-foreground">Sin costo · Podés deshacerlo antes de guardar</span>
          </div>
        </section>
      ) : (
        <section className="form-section">
          <h2>Asistente de diseño con IA</h2>
          <p className="section-caption">Charlá con el asistente: responde unas preguntas, analiza el logo y arma la página completa. Después le pedís cambios escribiendo, como en un chat.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={abrir}><Sparkles />Hablar con el asistente</Button>
            <Button type="button" variant="outline" onClick={() => window.dispatchEvent(new Event(ABRIR_CHAT))}><MessageSquare />Pedir un cambio</Button>
          </div>
        </section>
      )}

      <Dialog open={abierto} onOpenChange={(o) => { if (!o) cerrar(); }}>
        <DialogContent className={fase === "listo" ? "flex h-[92vh] w-[96vw] max-w-6xl flex-col overflow-hidden p-4 sm:p-6" : "max-h-[90vh] max-w-xl overflow-auto"}>
          <DialogHeader>
            <DialogTitle className={fase === "listo" && cliente ? "ai-shimmer" : undefined}>{titulo}</DialogTitle>
            <DialogDescription>{fase === "preguntas" ? `Paso ${paso + 1} de ${PASOS} · ${ayuda}` : ayuda}</DialogDescription>
          </DialogHeader>
          {fase === "preguntas" && <div className="ai-track" aria-hidden="true"><div style={{ width: `${Math.round(((paso + 1) / PASOS) * 100)}%` }} /></div>}

          {fase === "preguntas" && !enDatos && !enLogo && pregunta && (
            <div className="grid gap-2 sm:grid-cols-2">
              {pregunta.opciones.map((o, i) => (
                <button key={o.id} type="button" aria-pressed={resp[pregunta.clave] === o.id} onClick={() => elegir(pregunta.clave, o.id)} style={estilo(i)} className="ai-pop rounded-md border p-3 text-left text-xs transition hover:-translate-y-0.5 hover:bg-surface aria-pressed:border-primary">
                  <strong className="block text-sm">{o.nombre}</strong>{o.desc && <span className="text-muted-foreground">{o.desc}</span>}
                </button>
              ))}
            </div>
          )}

          {enDatos && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="WhatsApp" hint={waOk ? "Con código de país. Ej: 54 9 3544 542642" : "⚠ Revisá el número"}><input className="field-input" inputMode="tel" value={datos.whatsapp} onChange={(e) => setD("whatsapp", e.target.value)} placeholder="54 9 3544 542642" /></Field>
                <Field label="Teléfono (llamadas)"><input className="field-input" inputMode="tel" value={datos.telefono} onChange={(e) => setD("telefono", e.target.value)} /></Field>
                <Field label="Instagram" hint="Pegá el enlace o escribí @usuario"><input className="field-input" value={datos.instagram} onChange={(e) => setD("instagram", e.target.value)} placeholder="@tulocal" /></Field>
                <Field label="TikTok"><input className="field-input" value={datos.tiktok} onChange={(e) => setD("tiktok", e.target.value)} placeholder="@tulocal" /></Field>
                <Field label="Facebook"><input className="field-input" value={datos.facebook} onChange={(e) => setD("facebook", e.target.value)} /></Field>
                <Field label="Sitio web"><input className="field-input" value={datos.web} onChange={(e) => setD("web", e.target.value)} placeholder="tulocal.com" /></Field>
                <Field label="Ubicación en Google Maps"><input className="field-input" value={datos.maps_url} onChange={(e) => setD("maps_url", e.target.value)} /></Field>
                <Field label="Enlace de Google Reseñas"><input className="field-input" value={datos.review_url} onChange={(e) => setD("review_url", e.target.value)} /></Field>
                <div className="sm:col-span-2"><Field label="Horarios"><textarea className="field-input" rows={2} value={datos.horarios} onChange={(e) => setD("horarios", e.target.value)} placeholder="Lunes a sábados · 10:00 a 20:00" /></Field></div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Carta, menú o catálogo (PDF)" hint={datos.carta_url ? "✓ Cargada" : "Si no tenés, no se muestra el botón"}>
                  <input type="file" accept="application/pdf" className="field-input" disabled={subiendo} onChange={(e) => void subir([...(e.target.files ?? [])], "carta")} />
                </Field>
                <Field label="Fotos de tu local o trabajos" hint={`${datos.fotos.length} cargada${datos.fotos.length === 1 ? "" : "s"} · hasta 8`}>
                  <input type="file" accept="image/*" multiple className="field-input" disabled={subiendo} onChange={(e) => void subir([...(e.target.files ?? [])], "fotos")} />
                </Field>
              </div>
              <div>
                <p className="mb-2 text-xs font-medium">¿Qué querés mantener en tu página?</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Toggle label="Turnos online" checked={datos.funciones.turnos} onChange={(b) => setF("turnos", b)} />
                  <Toggle label="Preguntas frecuentes" checked={datos.funciones.faq} onChange={(b) => setF("faq", b)} />
                  <Toggle label="Galería de fotos" checked={datos.funciones.galeria} onChange={(b) => setF("galeria", b)} />
                  <Toggle label="Video" checked={datos.funciones.video} onChange={(b) => setF("video", b)} />
                  <Toggle label="Botón de compartir" checked={datos.funciones.compartir} onChange={(b) => setF("compartir", b)} />
                  <Toggle label="Contacto rápido" checked={datos.funciones.contacto} onChange={(b) => setF("contacto", b)} />
                  <Toggle label="Cartel «Abierto ahora»" checked={datos.funciones.abierto} onChange={(b) => setF("abierto", b)} />
                </div>
                <p className="mt-2 text-[10px] text-muted-foreground">El botón de reseñas de Google se muestra siempre.</p>
              </div>
              {!datos.whatsapp.trim() && !hayRedes && <p className="rounded-md border bg-surface p-3 text-xs text-muted-foreground">Sin WhatsApp ni redes la página queda muy vacía. Si podés, cargá al menos uno.</p>}
              <Button type="button" disabled={subiendo || !waOk} onClick={() => setPaso(PASO_LOGO)}>{subiendo ? "Subiendo…" : "Continuar"}</Button>
            </div>
          )}

          {enLogo && (form.logo_url && !falloLogo ? (
            <p className="rounded-md border bg-surface p-4 text-center text-xs" aria-live="polite">Leyendo el logo de {form.nombre}<span className="ai-caret" aria-hidden="true" /></p>
          ) : (
            <div className="space-y-3">
              {falloLogo && <p className="rounded-md border bg-surface p-3 text-xs">No pude leer el logo cargado. Subilo desde tu dispositivo (solo lo uso para analizar colores y forma) o seguí sin logo.</p>}
              <label className="block rounded-md border border-dashed p-4 text-center text-xs">
                Subir un logo (PNG, JPG o WebP){!cliente && " · también queda guardado en el local"}
                <input type="file" accept="image/*" className="mt-2 block w-full text-xs" onChange={(e) => { const f = e.target.files?.[0]; if (f) void subirLogo(f); }} />
              </label>
              {cliente && <p className="text-[10px] text-muted-foreground">Si querés cambiar el logo que se ve en tu página, escribinos por WhatsApp y lo hacemos nosotros.</p>}
              <Button type="button" variant="ghost" className="w-full" onClick={() => void correr(null)}>Continuar sin logo</Button>
            </div>
          ))}
          {fase === "preguntas" && paso > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => setPaso((n) => n - 1)}><ArrowLeft />Volver</Button>}

          {fase === "pensando" && (
            <div className="space-y-3 rounded-md border bg-surface p-4 font-mono text-xs" aria-live="polite">
              <div className="ai-track"><div style={{ width: `${pct}%` }} /></div>
              <ul className="space-y-2">
                {lineas.map((l, i) => <li key={`${i}-${l}`} className="flex items-center gap-2"><Check className="size-3.5 shrink-0 text-success" />{l}</li>)}
                {actual && <li className="flex items-start gap-2"><span className="mt-0.5 size-3.5 shrink-0 animate-pulse rounded-full bg-primary/60" /><span><Tipeo texto={actual} /></span></li>}
              </ul>
              {colores.length > 0 && <div className="flex gap-2 pt-1">{colores.map((c, i) => <span key={c} className="ai-pop size-8 rounded-full border" style={{ background: c, ...estilo(i) }} title={c} />)}</div>}
              <div className="ai-scan" />
            </div>
          )}

          {fase === "listo" && res && trabajo && (
            <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-6 md:grid-cols-[minmax(0,1fr)_300px]">
              <div className={`flex min-h-0 flex-col gap-3`}>
                <div className="flex gap-1 rounded-md bg-secondary p-1">
                  {([["chat", "Chat"], ["resumen", "Resumen"], ["vista", "Vista previa"]] as const).map(([id, nombre]) => (
                    <Button key={id} type="button" size="sm" className={`flex-1 ${id === "vista" ? "md:hidden" : ""}`} variant={vista === id ? "outline" : "ghost"} aria-pressed={vista === id} onClick={() => setVista(id)}>{nombre}</Button>
                  ))}
                </div>
                <div className={`min-h-0 flex-1 ${vista === "resumen" ? "hidden" : vista === "vista" ? "max-md:hidden" : ""}`}>
                  <Conversacion key={variante} local={trabajo} onCambio={setTrabajo} inicial={propuesta ?? undefined} confirmar={false} onVariante={() => void otraVariante()}
                    saludo={`¡Listo! Armé una propuesta para ${trabajo.nombre}. Mirala en la vista previa. Si querés cambiar algo, escribime con tus palabras.`} />
                </div>
                {vista === "vista" && <div className="min-h-0 flex-1 overflow-y-auto md:hidden"><div className="phone-frame"><MiniPage local={trabajo} preview huecos /></div></div>}
                {vista === "resumen" && (
                  <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      {res.colores.map((c, i) => <span key={c} className="ai-pop size-7 rounded-full border" style={{ background: c, ...estilo(i) }} title={c} />)}
                      <span className="ml-2 text-muted-foreground">Estilo: <strong className="text-foreground">{res.nombreEstilo}</strong></span>
                    </div>
                    {cliente && <p className="text-muted-foreground">{res.conLogo ? `Analicé ${res.colores.length} color${res.colores.length > 1 ? "es" : ""} de tu logo, evalué` : "Evalué"} 12 estilos y tomé {res.explicacion.length} decisiones para {form.nombre}.</p>}
                    <ul className="space-y-2">
                      {res.explicacion.map((e) => <li key={e.titulo} className="rounded-md border p-3"><strong>{e.titulo}.</strong> <span className="text-muted-foreground">{e.detalle}</span></li>)}
                    </ul>
                    {res.pendientes.length > 0 && (
                      <div className="rounded-md border bg-surface p-3">
                        <p className="mb-1 font-medium">Para que quede todavía mejor, completá:</p>
                        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">{res.pendientes.map((p) => <li key={p}>{p}</li>)}</ul>
                      </div>
                    )}
                    <Button type="button" variant="ghost" size="sm" onClick={abrir}>Empezar de nuevo</Button>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={aplicarWizard}><Check />{cliente ? "Aplicar a mi página" : "Aplicar diseño"}</Button>
                  <Button type="button" variant="outline" onClick={() => void otraVariante()}><RefreshCw />Otra variante</Button>
                </div>
              </div>
              <div className="min-h-0 overflow-y-auto max-md:hidden">
                <p className="mb-2 text-center text-[10px] text-muted-foreground">Vista previa en vivo</p>
                <div className="phone-frame mx-auto"><MiniPage local={trabajo} preview huecos /></div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
