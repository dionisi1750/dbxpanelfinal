import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMarca } from "@/lib/marca";
import { useNavigate } from "@tanstack/react-router";
import { AreaChart, Area, ResponsiveContainer, XAxis, Tooltip, CartesianGrid } from "recharts";
import {
  BarChart3,
  FileText,
  LifeBuoy,
  LogOut,
  MessageCircle,
  Plus,
  Save,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  ExternalLink,
  Image as ImageIcon,
  CalendarCheck, Sun, Moon, RefreshCw, Wand2 } from "lucide-react";
import { TurnosPanel } from "./turnos-editor";
import { Inicio } from "./client-extras";
import { Asistente } from "./studio/asistente";
import { ChatFlotante } from "./studio/chat-ia";
import { SobreSeccion } from "./sobre-seccion";
import { CANTIDADES, EFECTOS } from "./ambiente";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Brand, Busy, ErrorState, Loading } from "./common";
import { MiniPage } from "./mini-page";
import { Effects } from "./studio/effects";
import { Field, Toggle } from "./studio/fields";
import { QRStats } from "./qr-stats";
import * as api from "@/lib/api";
import { AMBIENTACIONES, ambientacionPorId, rangoSugerido } from "@/lib/ambientaciones";
import { validateLocal } from "@/lib/defaults";
import { SOPORTE_WHATSAPP_VISIBLE, normalizeWhatsapp, soporteLink } from "@/lib/whatsapp";
import { localLink } from "./common";
import type { Local, LocalInput, MiAcceso, Usuario } from "@/lib/types";

type Tab = "resumen" | "diseno" | "datos" | "contenido" | "ambientaciones" | "turnos" | "equipo" | "ayuda";

const toInput = (local: Local): LocalInput => {
  const { id: _id, owner_id: _owner, created_at: _c, updated_at: _u, escaneos_total: _t, ...rest } = local;
  return rest;
};

/** Solo estos campos viajan al servidor: el diseño nunca los acompaña. */
const DISENO_KEYS = ["acento", "tema", "estilo_botones", "fondo", "plantilla", "colores", "fuente", "radio", "alineacion", "disposicion", "orden_secciones", "efectos", "textos", "separacion", "texto_boton_resena", "secciones_ocultas", "logo"] as const;
const buildPatch = (f: LocalInput, diseno = false) => ({
  ...(diseno ? { diseno: f.diseno } : {}),
  nombre: f.nombre,
  review_url: f.review_url,
  place_id: f.place_id,
  whatsapp: normalizeWhatsapp(f.whatsapp).digits,
  whatsapp_msg: f.whatsapp_msg,
  instagram: f.instagram,
  facebook: f.facebook,
  tiktok: f.tiktok,
  web: f.web,
  telefono: f.telefono,
  maps_url: f.maps_url,
  horarios: f.horarios,
  mensaje_bienvenida: f.mensaje_bienvenida,
  botones_extra: f.botones_extra,
  config_visual: {
    galeria_fotos: f.config_visual.galeria_fotos,
    video_url: f.config_visual.video_url,
    carta_url: f.config_visual.carta_url,
    faq: f.config_visual.faq,
    promo: f.config_visual.promo,
    horarios_semana: f.config_visual.horarios_semana,
    ambientacion: f.config_visual.ambientacion,
    marca: f.config_visual.marca ?? {},
    ...(diseno ? Object.fromEntries(DISENO_KEYS.map((k) => [k, f.config_visual[k]])) : {}),
  },
});

function BotonTema() {
  const [light, setLight] = useState(() => localStorage.getItem("dbx-theme") === "light");
  useEffect(() => { document.documentElement.classList.toggle("light", light); localStorage.setItem("dbx-theme", light ? "light" : "dark"); }, [light]);
  return (
    <Button type="button" variant="ghost" size="sm" onClick={() => setLight(!light)} aria-label={light ? "Usar tema oscuro" : "Usar tema claro"}>
      {light ? <Moon /> : <Sun />}
    </Button>
  );
}

export function ClientPanel({ acceso, user }: { acceso: MiAcceso; user: Usuario }) {
  const query = useQuery({ queryKey: ["client-local", acceso.local_id], queryFn: () => api.getLocal(acceso.local_id) });
  const client = useQueryClient();
  const navigate = useNavigate();
  const logout = async () => {
    await api.signOut();
    client.clear();
    await navigate({ to: "/$slug/edit", params: { slug: acceso.slug } });
    window.location.reload();
  };
  return (
    <div className="client-shell">
      <header className="client-header">
        <div className="flex min-w-0 items-center gap-4">
          <Brand />
          <div className="hidden min-w-0 sm:block">
            <p className="truncate text-sm font-medium">{query.data?.nombre ?? acceso.nombre}</p>
            <p className="truncate text-[10px] text-muted-foreground">{user.email}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <BotonTema />
          <Button asChild variant="outline" size="sm">
            <a href={soporteLink(`Hola, necesito ayuda con el panel de ${acceso.nombre}.`)} target="_blank" rel="noopener noreferrer">
              <LifeBuoy />
              <span className="hidden sm:inline">Ayuda por WhatsApp</span>
            </a>
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => void logout()}>
            <LogOut />
            <span className="hidden sm:inline">Salir</span>
          </Button>
        </div>
      </header>
      <main className="client-main">
        {query.data ? (
          <Editor key={query.data.id} local={query.data} acceso={acceso} />
        ) : query.isError ? (
          <ErrorState message={query.error.message} retry={() => void query.refetch()} />
        ) : (
          <Loading />
        )}
      </main>
    </div>
  );
}

function Editor({ local, acceso }: { local: Local; acceso: MiAcceso }) {
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>("resumen");
  const [form, setForm] = useState<LocalInput>(() => toInput(local));
  const [saved, setSaved] = useState<string>(() => JSON.stringify(buildPatch(toInput(local))));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [tocoDiseno, setTocoDiseno] = useState(false);
  const [previo, setPrevio] = useState<LocalInput | null>(null);
  const dirty = useMemo(() => JSON.stringify(buildPatch(form, tocoDiseno)) !== saved, [form, saved, tocoDiseno]);
  const editable = tab === "datos" || tab === "contenido" || tab === "ambientaciones" || tab === "diseno";
  const v = form.config_visual;
  const set = <K extends keyof LocalInput>(key: K, value: LocalInput[K]) => setForm((p) => ({ ...p, [key]: value }));
  const setVisual = (next: LocalInput["config_visual"]) => setForm((p) => ({ ...p, config_visual: next }));

  /** Cambios del asistente: quedan en la vista previa hasta tocar «Guardar cambios». */
  const proponer = (f: LocalInput) => { setPrevio((a) => a ?? form); setForm(f); setTocoDiseno(true); };
  const save = async () => {
    setSaving(true);
    try {
      validateLocal(form);
      if (form.botones_extra.some((b) => !b.texto.trim() || !b.link.trim()))
        throw new Error("Completá el texto y el enlace de todos los botones extra.");
      if (v.faq.some((f) => !f.pregunta.trim() || !f.respuesta.trim()))
        throw new Error("Completá todas las preguntas y respuestas.");
      const updated = await api.clienteActualizarLocal(local.id, buildPatch(form, tocoDiseno));
      const next = toInput({ ...updated, escaneos_total: 0 });
      setForm((p) => ({ ...p, whatsapp: next.whatsapp }));
      setSaved(JSON.stringify(buildPatch({ ...form, whatsapp: next.whatsapp }, false)));
      setTocoDiseno(false);
      setPrevio(null);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["client-local"] }),
        client.invalidateQueries({ queryKey: ["public-local"] }),
      ]);
      toast.success("Cambios guardados. Tu página ya está actualizada.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos guardar los cambios.");
    } finally {
      setSaving(false);
    }
  };

  const upload = async (files: File[], kind: "photos" | "pdf") => {
    if (!files.length) return;
    setUploading(true);
    try {
      if (kind === "photos") {
        if (files.length + v.galeria_fotos.length > 8) throw new Error("Podés subir hasta 8 fotos.");
        const urls = await Promise.all(files.map(api.uploadImage));
        setVisual({ ...v, galeria_fotos: [...v.galeria_fotos, ...urls] });
      } else {
        const file = files[0];
        if (file) setVisual({ ...v, carta_url: await api.uploadCarta(file) });
      }
      toast.success("Archivo cargado. Recordá guardar los cambios.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos cargar el archivo.");
    } finally {
      setUploading(false);
    }
  };

  const tabs: { id: Tab; label: string; icon: typeof BarChart3; hidden?: boolean }[] = [
    { id: "resumen", label: "Inicio", icon: BarChart3 },
    { id: "diseno", label: "Asistente IA", icon: Wand2 },
    { id: "datos", label: "Mis datos", icon: FileText },
    { id: "contenido", label: "Contenido", icon: ImageIcon },
    { id: "ambientaciones", label: "Ambientaciones", icon: Sparkles },
    { id: "equipo", label: "Mi equipo", icon: Users, hidden: acceso.rol !== "principal" },
    { id: "turnos", label: "Turnos", icon: CalendarCheck },
    { id: "ayuda", label: "Ayuda", icon: LifeBuoy },
  ];
  const wa = normalizeWhatsapp(form.whatsapp);
  useMarca(form);
  const [recargando, setRecargando] = useState(false);
  const recargar = async () => {
    setRecargando(true);
    await client.refetchQueries({ type: "active" });
    setRecargando(false);
    toast.success("Datos actualizados");
  };
  const marca = v.marca ?? {};
  const avisos = useQuery({ queryKey: ["turnos-resumen", local.id], queryFn: () => api.resumenTurnos(local.id), refetchInterval: 10_000, retry: false });
  const pendientes = avisos.data?.pendientes ?? 0;
  const antes = useRef<number | null>(null);
  useEffect(() => {
    if (avisos.data === undefined) return;
    if (antes.current !== null && pendientes > antes.current) toast.info("Llegó un turno nuevo", { action: { label: "Ver", onClick: () => setTab("turnos") } });
    antes.current = pendientes;
  }, [pendientes, avisos.data]);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow mb-2">Panel de tu página</p>
          <h1 className="text-[28px] font-semibold">{local.nombre}</h1>
        </div>
        <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" disabled={recargando} onClick={() => void recargar()}>
          <RefreshCw className={recargando ? "animate-spin" : ""} />
          Recargar página
        </Button>
        <Button asChild variant="outline" size="sm">
          <a href={localLink(local.slug)} target="_blank" rel="noopener noreferrer">
            <ExternalLink />
            Ver mi página
          </a>
        </Button>
        </div>
      </div>
      <nav className="client-tabs mt-6" aria-label="Secciones del panel">
        {tabs
          .filter((t) => !t.hidden)
          .map((t) => (
            <Button key={t.id} type="button" size="sm" variant={tab === t.id ? "outline" : "ghost"} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
              <t.icon />
              {t.label}
              {t.id === "diseno" && <span className="ml-1 rounded-full bg-primary px-1.5 text-[9px] font-semibold text-primary-foreground">Nuevo</span>}
              {t.id === "turnos" && pendientes > 0 && <span className="ml-1 rounded-full bg-destructive px-1.5 text-[9px] font-semibold text-white">{pendientes}</span>}
            </Button>
          ))}
      </nav>
      <div className={`mt-8 ${editable ? "studio-grid" : ""}`}>
        <div className="min-w-0">
          <SobreSeccion tab={tab} />
          {tab === "resumen" && (
            <>
              <Inicio local={local} form={form} go={setTab} />
              <div className="mt-8"><Resumen local={local} /></div>
            </>
          )}
          {tab === "diseno" && (
            <div className="space-y-5">
              <Asistente cliente localId={local.id} form={form} onChange={proponer} />
              {previo && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-surface p-4 text-xs">
                  <span>Hiciste cambios con el asistente. Todavía <strong>no está publicado</strong>: tocá «Guardar cambios» cuando te guste.</span>
                  <Button type="button" variant="outline" size="sm" onClick={() => { setForm(previo); setPrevio(null); setTocoDiseno(false); }}>Volver a como estaba</Button>
                </div>
              )}
            </div>
          )}
          {tab === "datos" && (
            <>
              <section className="form-section">
                <h2>Tu marca en el navegador</h2>
                <p className="section-caption">El nombre y el ícono de la pestaña de tu página.</p>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Nombre de la pestaña" hint="Vacío: se usa el nombre de tu local.">
                    <input className="field-input" maxLength={60} value={marca.titulo ?? ""} placeholder={form.nombre} onChange={(e) => setVisual({ ...v, marca: { ...marca, titulo: e.target.value } })} />
                  </Field>
                  <Field label="Favicon" hint="Imagen cuadrada. Vacío: se usa tu logo.">
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="field-input" disabled={uploading} onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploading(true);
                      api.uploadImage(file)
                        .then((url) => setForm((p) => ({ ...p, config_visual: { ...p.config_visual, marca: { ...p.config_visual.marca, favicon: url } } })))
                        .catch(() => toast.error("No pudimos subir el ícono."))
                        .finally(() => setUploading(false));
                    }} />
                  </Field>
                </div>
              </section>
              <section className="form-section">
                <h2>Datos de tu local</h2>
                <p className="section-caption">Lo que tus clientes ven y usan para contactarte.</p>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Nombre del local">
                    <input className="field-input" value={form.nombre} onChange={(e) => set("nombre", e.target.value)} />
                  </Field>
                  <Field label="Mensaje de bienvenida" hint="Usá {local} para incluir el nombre.">
                    <input className="field-input" value={form.mensaje_bienvenida} onChange={(e) => set("mensaje_bienvenida", e.target.value)} />
                  </Field>
                  <Field
                    label="WhatsApp"
                    hint={
                      form.whatsapp
                        ? wa.ok
                          ? `✓ Se abrirá ${wa.visible}${wa.nota ? ` · ${wa.nota}` : ""}`
                          : `⚠ ${wa.nota || "Revisá el número."}`
                        : "Con código de país, sin 0 ni 15. Argentina: 54 9 + código de área + número. Ej: 54 9 3544 542642"
                    }
                  >
                    <input className="field-input" inputMode="tel" value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} placeholder="54 9 3544 542642" />
                  </Field>
                  <Field label="Mensaje que llega por WhatsApp">
                    <input className="field-input" value={form.whatsapp_msg} onChange={(e) => set("whatsapp_msg", e.target.value)} />
                  </Field>
                  <Field label="Teléfono (para llamadas)" hint="Con código de área. Ej: +54 3544 542642">
                    <input className="field-input" inputMode="tel" value={form.telefono} onChange={(e) => set("telefono", e.target.value)} />
                  </Field>
                  <Field label="Ubicación (Google Maps)">
                    <input type="url" className="field-input" value={form.maps_url} onChange={(e) => set("maps_url", e.target.value)} placeholder="https://maps.google.com/..." />
                  </Field>
                  <Field label="Instagram">
                    <input type="url" className="field-input" value={form.instagram} onChange={(e) => set("instagram", e.target.value)} placeholder="https://instagram.com/tulocal" />
                  </Field>
                  <Field label="Facebook">
                    <input type="url" className="field-input" value={form.facebook} onChange={(e) => set("facebook", e.target.value)} placeholder="https://facebook.com/tulocal" />
                  </Field>
                  <Field label="TikTok">
                    <input type="url" className="field-input" value={form.tiktok} onChange={(e) => set("tiktok", e.target.value)} placeholder="https://tiktok.com/@tulocal" />
                  </Field>
                  <Field label="Sitio web">
                    <input type="url" className="field-input" value={form.web} onChange={(e) => set("web", e.target.value)} placeholder="https://tulocal.com" />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Enlace de Google Reseñas" hint="Si lo cambiás, probá el botón de tu página para confirmar que abre bien.">
                      <input type="url" className="field-input" value={form.review_url} onChange={(e) => set("review_url", e.target.value)} placeholder="https://g.page/r/.../review" />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <Field label="Horarios (texto)">
                      <textarea className="field-input" value={form.horarios} onChange={(e) => set("horarios", e.target.value)} placeholder="Lunes a sábados · 10:00 a 20:00" />
                    </Field>
                  </div>
                </div>
              </section>
              <section className="form-section">
                <div className="flex items-center justify-between gap-3">
                  <h2>Botones extra · {form.botones_extra.length}/5</h2>
                  <Button type="button" variant="outline" size="sm" disabled={form.botones_extra.length >= 5} onClick={() => set("botones_extra", [...form.botones_extra, { texto: "", link: "", icono: "link" }])}>
                    <Plus />
                    Agregar
                  </Button>
                </div>
                <div className="mt-5 space-y-5">
                  {form.botones_extra.map((b, i) => (
                    <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b pb-5">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={`Texto del botón ${i + 1}`}>
                          <input className="field-input" value={b.texto} onChange={(e) => set("botones_extra", form.botones_extra.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)))} />
                        </Field>
                        <Field label="Ícono">
                          <select className="field-input" value={b.icono} onChange={(e) => set("botones_extra", form.botones_extra.map((x, j) => (j === i ? { ...x, icono: e.target.value } : x)))}>
                            <option value="link">Enlace</option>
                            <option value="calendar">Calendario</option>
                            <option value="shopping">Tienda</option>
                            <option value="star">Estrella</option>
                          </select>
                        </Field>
                        <div className="sm:col-span-2">
                          <Field label="Enlace">
                            <input type="url" className="field-input" value={b.link} onChange={(e) => set("botones_extra", form.botones_extra.map((x, j) => (j === i ? { ...x, link: e.target.value } : x)))} placeholder="https://..." />
                          </Field>
                        </div>
                      </div>
                      <Button type="button" variant="ghost" size="icon" aria-label={`Quitar botón ${i + 1}`} onClick={() => set("botones_extra", form.botones_extra.filter((_, j) => j !== i))}>
                        <Trash2 />
                      </Button>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
          {tab === "contenido" && (
            <Effects clientMode visual={v} onChange={setVisual} uploading={uploading} uploadPhotos={(f) => void upload(f, "photos")} uploadCarta={(f) => void upload(f, "pdf")} />
          )}
          {tab === "ambientaciones" && <Ambientaciones visual={v} onChange={setVisual} />}
          {tab === "equipo" && <Equipo localId={local.id} />}
          {tab === "turnos" && <TurnosPanel localId={local.id} nombreLocal={local.nombre} whatsappLocal={local.whatsapp} />}
          {tab === "ayuda" && <Ayuda nombre={local.nombre} />}
          {editable && (
            <div className="sticky bottom-4 z-10 mt-2 flex items-center justify-between gap-3 rounded-lg border bg-background p-3 shadow-sm">
              <p className="text-xs text-muted-foreground">{dirty ? "Tenés cambios sin guardar." : "Todo guardado."}</p>
              <Button type="button" disabled={!dirty || saving || uploading} onClick={() => void save()}>
                {saving ? <Busy>Guardando...</Busy> : <><Save />Guardar cambios</>}
              </Button>
            </div>
          )}
        </div>
        {editable && (
          <aside className="studio-preview">
            <p className="mb-5 flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <span className="size-1.5 rounded-full bg-success" />
              Así se ve tu página
            </p>
            <div className="phone-frame">
              <MiniPage local={form} preview />
            </div>
            <p className="mt-4 text-center text-[10px] text-muted-foreground">Vista previa en vivo de tu página.</p>
          </aside>
        )}
      </div>
      <ChatFlotante cliente local={form} localId={local.id} onCambio={(f) => { proponer(f); setTab("diseno"); }} />
    </>
  );
}

function Resumen({ local }: { local: Local }) {
  const stats = useQuery({ queryKey: ["stats", local.id], queryFn: () => api.getStats(local.id), refetchInterval: 10_000 });
  const qrs = useQuery({
    queryKey: ["qrs", local.id],
    queryFn: async () => (await api.listQRs()).filter((qr) => qr.local_id === local.id), // solo los QR de ESTE local
  });
  return (
    <>
      <section className="chart-section">
        <h2 className="text-sm font-medium">Visitas a tu página</h2>
        <p className="mt-1 text-[11px] text-muted-foreground">Cada vez que alguien abre tu tarjeta o tu QR. Últimos 30 días.</p>
        {stats.isPending ? (
          <Loading />
        ) : stats.isError ? (
          <ErrorState message={stats.error.message} retry={() => void stats.refetch()} />
        ) : (
          <>
            <div className="mt-4 flex gap-8">
              <div>
                <strong className="font-display text-2xl">{stats.data.total.toLocaleString("es-AR")}</strong>
                <p className="text-[10px] text-muted-foreground">Total</p>
              </div>
              <div>
                <strong className="font-display text-2xl">{stats.data.last30Days.toLocaleString("es-AR")}</strong>
                <p className="text-[10px] text-muted-foreground">Últimos 30 días</p>
              </div>
            </div>
            <div className="mt-4 h-40">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.data.porDia}>
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
                  <XAxis dataKey="fecha" interval={7} tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(s) => String(s).slice(5)} />
                  <Tooltip content={({ active, payload, label }) => (active && payload?.length ? <div className="rounded border bg-popover p-3 text-xs">{String(label)}<p>{String(payload[0]?.value)} visitas</p></div> : null)} />
                  <Area type="monotone" dataKey="cantidad" stroke="var(--chart)" fill="var(--chart-fill)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </section>
      <section className="mt-8">
        <h2 className="text-sm font-medium">Tus códigos QR</h2>
        {qrs.isPending ? (
          <Loading />
        ) : qrs.isError ? (
          <ErrorState message={qrs.error.message} retry={() => void qrs.refetch()} />
        ) : qrs.data.length === 0 ? (
          <p className="mt-3 text-xs text-muted-foreground">Todavía no tenés códigos QR asociados a tu página.</p>
        ) : (
          qrs.data.map((qr, i) => (
            <div key={qr.id} className="mt-4">
              <p className="text-xs font-medium">
                {/^placa[\s-]*\d+$/i.test(qr.nombre.trim()) ? (qrs.data.length > 1 ? `Tu placa ${i + 1}` : "Tu placa") : qr.nombre} <span className="text-muted-foreground">· {qr.escaneos_total.toLocaleString("es-AR")} escaneos</span>
              </p>
              <QRStats id={qr.id} />
            </div>
          ))
        )}
      </section>
    </>
  );
}

function Ambientaciones({ visual: v, onChange }: { visual: Local["config_visual"]; onChange: (v: Local["config_visual"]) => void }) {
  const a = v.ambientacion;
  const set = (patch: Partial<typeof a>) => onChange({ ...v, ambientacion: { ...a, ...patch } });
  const elegir = (id: string) => {
    if (!id) return set({ tipo: "", activa: false, desde: "", hasta: "", mensaje: "" });
    set({ tipo: id, activa: true, mensaje: "", ...rangoSugerido(id) });
  };
  const actual = ambientacionPorId(a.tipo);
  return (
    <section className="form-section">
      <h2>Ambientaciones de temporada</h2>
      <p className="section-caption">Decorá tu página para fechas especiales. Se suma al diseño, sin cambiarlo.</p>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        <button type="button" className="ambiente-option" aria-pressed={!a.tipo} onClick={() => elegir("")}>
          <span className="emoji">🚫</span>
          Ninguna
        </button>
        {AMBIENTACIONES.map((item) => (
          <button key={item.id} type="button" className="ambiente-option" aria-pressed={a.tipo === item.id} onClick={() => elegir(item.id)}>
            <span className="emoji">{item.emojis[0]}</span>
            {item.nombre}
          </button>
        ))}
      </div>
      {actual && (
        <div className="mt-6 space-y-5">
          <Toggle label="Ambientación activa" checked={a.activa} onChange={(b) => set({ activa: b })} hint="Apagala para ocultarla sin perder la configuración." />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Mostrar desde">
              <input type="date" className="field-input" value={a.desde} onChange={(e) => set({ desde: e.target.value })} />
            </Field>
            <Field label="Mostrar hasta">
              <input type="date" className="field-input" value={a.hasta} onChange={(e) => set({ hasta: e.target.value })} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => set(rangoSugerido(actual.id))}>
              Usar las fechas sugeridas
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => set({ desde: "", hasta: "" })}>
              Dejarla siempre activa
            </Button>
          </div>
          <Field label="Efecto de los emojis">
            <div className="flex flex-wrap gap-2">
              {EFECTOS.map(([id, nombre]) => <Button key={id} type="button" size="sm" variant={(a.efecto ?? "caer") === id ? "default" : "outline"} aria-pressed={(a.efecto ?? "caer") === id} onClick={() => set({ efecto: id })}>{nombre}</Button>)}
            </div>
          </Field>
          <Field label="Cantidad">
            <div className="flex flex-wrap gap-2">
              {CANTIDADES.map(([id, nombre]) => <Button key={id} type="button" size="sm" variant={(a.intensidad ?? "normal") === id ? "default" : "outline"} aria-pressed={(a.intensidad ?? "normal") === id} onClick={() => set({ intensidad: id })}>{nombre}</Button>)}
            </div>
          </Field>
          <Toggle label="Tocar la pantalla lanza emojis" checked={Boolean(a.toque)} onChange={(b) => set({ toque: b })} hint="Probalo tocando la vista previa." />
          <Field label="Sorpresa (opcional)" hint="Aparece al tocar «Abrí tu sorpresa». No puede hablar de reseñas.">
            <input className="field-input" maxLength={80} value={a.sorpresa ?? ""} onChange={(e) => set({ sorpresa: e.target.value })} placeholder="Mostrá esto en el mostrador y te regalamos un café" />
          </Field>
          {typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches && (
            <p className="rounded-md border bg-surface p-3 text-[11px]">Tu equipo tiene las animaciones apagadas, por eso ves los emojis quietos. En Windows: Configuración → Accesibilidad → Efectos visuales → Efectos de animación.</p>
          )}
          <Field label="Saludo (opcional)" hint={`Si lo dejás vacío se muestra «${actual.saludo}».`}>
            <input className="field-input" maxLength={80} value={a.mensaje} onChange={(e) => set({ mensaje: e.target.value })} placeholder={actual.saludo} />
          </Field>
          <p className="text-[11px] text-muted-foreground">Con fechas cargadas, la ambientación se enciende y se apaga sola.</p>
        </div>
      )}
    </section>
  );
}

function Equipo({ localId }: { localId: string }) {
  const client = useQueryClient();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const query = useQuery({ queryKey: ["colaboradores", localId], queryFn: () => api.listColaboradores(localId) });
  const refresh = () => client.invalidateQueries({ queryKey: ["colaboradores", localId] });
  const invite = async () => {
    setBusy(true);
    try {
      await api.invitarColaborador(localId, email.trim());
      setEmail("");
      await refresh();
      toast.success("Invitación enviada. La persona recibirá un email para elegir su contraseña.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos enviar la invitación.");
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string, mail: string) => {
    if (!window.confirm(`¿Quitar el acceso de ${mail}?`)) return;
    try {
      await api.quitarColaborador(localId, id);
      await refresh();
      toast.success("Acceso quitado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos quitar el acceso.");
    }
  };
  return (
    <section className="form-section">
      <h2>Personas con acceso</h2>
      <p className="section-caption">Sumá hasta 5 personas de tu equipo. Podrán editar los datos, el contenido y el diseño de tu página.</p>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState message={query.error.message} retry={() => void query.refetch()} />
      ) : (
        <ul className="divide-y rounded-md border">
          {query.data.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 p-3 text-xs">
              <span className="min-w-0 truncate">{c.email}</span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="rounded border bg-surface px-2 py-0.5 text-[9px]">{c.rol === "principal" ? "Titular" : "Colaborador"}</span>
                {c.rol === "colaborador" && (
                  <Button type="button" variant="ghost" size="icon" aria-label={`Quitar a ${c.email}`} onClick={() => void remove(c.id, c.email)}>
                    <Trash2 />
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <form
        className="mt-6 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void invite();
        }}
      >
        <div className="min-w-[220px] flex-1">
          <Field label="Email de la persona">
            <input type="email" required className="field-input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="persona@email.com" />
          </Field>
        </div>
        <Button type="submit" disabled={busy || !email.trim()}>
          {busy ? <Busy /> : <UserPlus />}
          Invitar
        </Button>
      </form>
    </section>
  );
}

const GUIA: { titulo: string; texto: string }[] = [
  { titulo: "¿Cómo cambio mi WhatsApp o mis redes?", texto: "Entrá a «Mis datos», escribí el dato nuevo y tocá «Guardar cambios». Para WhatsApp usá el formato 54 9 + código de área (sin 0) + número (sin 15). Por ejemplo: 54 9 3544 542642. Debajo del campo vas a ver si el número quedó bien." },
  { titulo: "¿Cómo cambio la ubicación?", texto: "Abrí tu local en Google Maps, tocá «Compartir», copiá el enlace y pegalo en «Ubicación» dentro de «Mis datos»." },
  { titulo: "¿Cómo subo fotos, mi carta o un video?", texto: "En «Contenido» podés subir hasta 8 fotos, un PDF con tu carta o menú y pegar un enlace de YouTube. Después de subir, tocá «Guardar cambios»." },
  { titulo: "¿Cómo cargo mis horarios?", texto: "En «Mis datos» escribís los horarios en texto. En «Contenido» podés armar la semana por turnos; así tu página puede mostrar «Abierto ahora» según la hora." },
  { titulo: "¿Qué son las novedades?", texto: "Es un aviso destacado arriba de tu página (por ejemplo «Ahora abrimos los domingos»). Podés ponerle un enlace y una fecha de vencimiento. No puede hablar de reseñas." },
  { titulo: "¿Cómo activo una ambientación de temporada?", texto: "Entrá a «Ambientaciones», elegí la fecha (Navidad, Pascuas, etc.) y dejala activa. Con las fechas cargadas se prende y se apaga sola." },
  { titulo: "¿Cómo veo cuánta gente entró?", texto: "En «Resumen» ves las visitas totales y de los últimos 30 días, y los escaneos de cada uno de tus códigos QR." },
  { titulo: "¿Cómo sumo a alguien de mi equipo?", texto: "En «Mi equipo» escribí su email y tocá «Invitar». Le llega un mail para elegir su contraseña. Solo el titular puede sumar o quitar personas." },
  { titulo: "¿Cómo cambio el diseño de mi página?", texto: "Entrá a «Asistente IA» y tocá «Armá tu página con el asistente»: analiza tu logo y arma colores, estilo, animaciones y orden. Para pedir cambios, tocá «Hablar con el asistente». Podés probar otras variantes y volver al diseño anterior antes de guardar. El logo lo cambiamos nosotros: escribinos por WhatsApp." },
  { titulo: "Reseñas de Google", texto: "El botón de reseña le aparece a todas las personas por igual. Google no permite pedir solo reseñas buenas ni ofrecer premios o descuentos a cambio." },
];

function Ayuda({ nombre }: { nombre: string }) {
  return (
    <section className="form-section">
      <h2>Guía rápida</h2>
      <p className="section-caption">Si algo no queda claro, escribinos y te ayudamos.</p>
      <div className="rounded-md border">
        {GUIA.map((g) => (
          <details key={g.titulo} className="mini-faq border-t px-4 first:border-t-0">
            <summary>{g.titulo}</summary>
            <p className="pt-3 text-xs leading-relaxed text-muted-foreground">{g.texto}</p>
          </details>
        ))}
      </div>
      <div className="mt-6 rounded-md border bg-surface p-4">
        <p className="text-sm font-medium">¿Necesitás ayuda?</p>
        <p className="mt-1 text-xs text-muted-foreground">Escribinos por WhatsApp al {SOPORTE_WHATSAPP_VISIBLE}.</p>
        <Button asChild className="mt-4">
          <a href={soporteLink(`Hola, necesito ayuda con el panel de ${nombre}.`)} target="_blank" rel="noopener noreferrer">
            <MessageCircle />
            Escribir por WhatsApp
          </a>
        </Button>
      </div>
      <p className="mt-5 text-[10px] text-muted-foreground">
        Para poder ayudarte si algo sale mal, guardamos un historial de los cambios que se hacen en tu página (qué se modificó y cuándo).
      </p>
    </section>
  );
}
