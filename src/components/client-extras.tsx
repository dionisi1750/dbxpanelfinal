import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Download, MessageCircle, QrCode, Share2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import * as api from "@/lib/api";
import { localLink } from "./common";
import { ahoraAR, horaCorta, NOMBRE_DIA, sumarDias } from "@/lib/turnos";
import type { Local, LocalInput } from "@/lib/types";

type Destino = "datos" | "contenido" | "ambientaciones" | "turnos" | "diseno";

const suma = (xs: { cantidad: number }[]) => xs.reduce((s, x) => s + x.cantidad, 0);

/** Todo lo que el cliente ve al abrir su panel: hoy, avisos, progreso, datos útiles y herramientas. */
export function Inicio({ local, form, go }: { local: Local; form: LocalInput; go: (t: Destino) => void }) {
  const client = useQueryClient();
  const hoy = ahoraAR().fecha;
  const stats = useQuery({ queryKey: ["stats", local.id], queryFn: () => api.getStats(local.id), refetchInterval: 10_000 });
  const resumen = useQuery({ queryKey: ["turnos-resumen", local.id], queryFn: () => api.resumenTurnos(local.id), refetchInterval: 10_000, retry: false });
  const turnosHoy = useQuery({ queryKey: ["turnos-hoy", local.id, hoy], queryFn: () => api.listarTurnos(local.id, hoy, hoy), refetchInterval: 10_000, retry: false });
  const v = form.config_visual;

  const dias = stats.data?.porDia ?? [];
  const visitasHoy = dias.find((d) => d.fecha === hoy)?.cantidad ?? 0;
  const promedio = dias.length ? suma(dias) / 30 : 0;
  const semana = suma(dias.filter((d) => d.fecha > sumarDias(hoy, -7)));
  const anterior = suma(dias.filter((d) => d.fecha <= sumarDias(hoy, -7) && d.fecha > sumarDias(hoy, -14)));

  const confirmar = async (id: string) => {
    try {
      await api.cambiarEstadoTurno(id, "confirmado");
      await Promise.all([client.invalidateQueries({ queryKey: ["turnos-hoy"] }), client.invalidateQueries({ queryKey: ["turnos-resumen"] })]);
      toast.success("Turno confirmado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos confirmar el turno.");
    }
  };

  // ---- avisos dentro del panel ----
  const avisos: { texto: string; accion?: string; ir?: Destino }[] = [];
  const pend = resumen.data?.pendientes ?? 0;
  if (pend > 0) avisos.push({ texto: `Tenés ${pend} turno${pend > 1 ? "s" : ""} sin confirmar.`, accion: "Ver turnos", ir: "turnos" });
  if (v.promo.activo && v.promo.vence) {
    const faltan = Math.round((Date.parse(`${v.promo.vence}T12:00:00Z`) - Date.parse(`${hoy}T12:00:00Z`)) / 86_400_000);
    if (faltan < 0) avisos.push({ texto: "Tu novedad ya venció. Renovala o apagala para que no quede vieja.", accion: "Editar", ir: "contenido" });
    else if (faltan <= 3) avisos.push({ texto: faltan === 0 ? "Tu novedad vence hoy." : `Tu novedad vence en ${faltan} día${faltan > 1 ? "s" : ""}.`, accion: "Renovar", ir: "contenido" });
  }
  if (anterior >= 5 && semana >= anterior * 1.2) avisos.push({ texto: `Esta semana tuviste ${Math.round((semana / anterior - 1) * 100)}% más visitas que la anterior. ¡Buen momento para sumar una promo!` });
  if (anterior >= 5 && semana <= anterior * 0.7) avisos.push({ texto: "Las visitas bajaron respecto de la semana pasada. Una novedad o una promo nueva suele ayudar.", accion: "Crear novedad", ir: "contenido" });
  if (stats.data && stats.data.total > 0 && suma(dias.filter((d) => d.fecha > sumarDias(hoy, -14))) === 0) avisos.push({ texto: "Hace 2 semanas que nadie entra a tu página. ¿Está colocado el QR en el local?" });

  return (
    <div className="space-y-6">
      <button type="button" onClick={() => go("diseno")} className="ai-glow flex w-full items-center justify-between gap-4 rounded-xl bg-surface p-4 text-left">
        <span><span className="ai-shimmer block font-display text-base font-semibold">Tu asistente de diseño con IA</span><span className="text-xs text-muted-foreground">Contale cómo es tu local: analiza tu logo y arma tu página. Los cambios se los pedís escribiendo.</span></span>
        <span className="flex shrink-0 items-center gap-2 text-xs font-medium"><Sparkles className="size-4" />Probalo</span>
      </button>
      <section className="chart-section">
        <h2 className="text-sm font-medium">Hoy en tu local</h2>
        <div className="mt-4 grid grid-cols-3 gap-4 text-center">
          <div><strong className="font-display text-2xl">{visitasHoy}</strong><p className="text-[10px] text-muted-foreground">Visitas hoy · promedio {promedio.toFixed(1).replace(".", ",")}</p></div>
          <div><strong className="font-display text-2xl">{resumen.data?.hoy ?? "–"}</strong><p className="text-[10px] text-muted-foreground">Turnos hoy</p></div>
          <div><strong className="font-display text-2xl">{resumen.data ? pend : "–"}</strong><p className="text-[10px] text-muted-foreground">Sin confirmar</p></div>
        </div>
        {turnosHoy.data && turnosHoy.data.filter((t) => t.estado !== "cancelado").length > 0 && (
          <ul className="mt-4 divide-y rounded-md border">
            {turnosHoy.data.filter((t) => t.estado !== "cancelado").sort((a, b) => (a.hora ?? "").localeCompare(b.hora ?? "")).map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 p-3 text-xs">
                <span className="min-w-0 truncate"><strong>{horaCorta(t.hora) || "Todo el día"}</strong> · {t.nombre}{t.servicio ? ` · ${t.servicio}` : ""}</span>
                <span className="flex shrink-0 items-center gap-1">
                  {t.estado === "pendiente" && <Button type="button" size="sm" variant="outline" onClick={() => void confirmar(t.id)}><Check />Confirmar</Button>}
                  <Button asChild size="sm" variant="ghost"><a href={`https://wa.me/${t.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${t.nombre}`}><MessageCircle /></a></Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {avisos.length > 0 && (
        <section className="space-y-2">
          {avisos.slice(0, 3).map((a) => (
            <div key={a.texto} className="flex items-center justify-between gap-3 rounded-md border bg-surface p-3 text-xs">
              <span>{a.texto}</span>
              {a.ir && <Button type="button" size="sm" variant="outline" onClick={() => go(a.ir!)}>{a.accion}</Button>}
            </div>
          ))}
        </section>
      )}

      <Progreso local={local} form={form} go={go} />
      <Datos dias={dias} />
      <Herramientas local={local} form={form} />
    </div>
  );
}

/** Lista de pasos opcionales: se agrega o se "deja así"; ambas cosas suman al porcentaje. */
function Progreso({ local, form, go }: { local: Local; form: LocalInput; go: (t: Destino) => void }) {
  const clave = `dbx-omitidos-${local.id}`;
  const [omitidos, setOmitidos] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(clave) ?? "[]") as string[]; } catch { return []; }
  });
  const guardar = (next: string[]) => {
    setOmitidos(next);
    try { localStorage.setItem(clave, JSON.stringify(next)); } catch { /* sin almacenamiento */ }
  };
  const v = form.config_visual;
  const pasos: { id: string; texto: string; hecho: boolean; ir: Destino }[] = [
    { id: "whatsapp", texto: "Agregá tu WhatsApp para que te escriban con un toque", hecho: Boolean(form.whatsapp.trim()), ir: "datos" },
    { id: "horarios", texto: "Cargá tus horarios", hecho: Boolean(form.horarios.trim()), ir: "datos" },
    { id: "maps", texto: "Sumá tu ubicación de Google Maps", hecho: Boolean(form.maps_url.trim()), ir: "datos" },
    { id: "redes", texto: "Enlazá tu Instagram, Facebook, TikTok o web", hecho: Boolean(form.instagram || form.facebook || form.tiktok || form.web), ir: "datos" },
    { id: "fotos", texto: "Subí algunas fotos de tu local o tus trabajos", hecho: v.galeria_fotos.length > 0, ir: "contenido" },
    { id: "carta", texto: "Subí tu carta, menú o lista de precios en PDF", hecho: Boolean(v.carta_url), ir: "contenido" },
    { id: "promo", texto: "Publicá una novedad o promo", hecho: v.promo.activo && Boolean(v.promo.texto.trim()), ir: "contenido" },
    { id: "faq", texto: "Respondé las preguntas más comunes de tus clientes", hecho: v.faq.length > 0, ir: "contenido" },
    { id: "resena", texto: "Agregá el enlace para que te dejen reseñas en Google", hecho: Boolean(form.review_url.trim()), ir: "datos" },
  ];
  const resueltos = pasos.filter((p) => p.hecho || omitidos.includes(p.id)).length;
  const pct = Math.round((resueltos / pasos.length) * 100);
  const pendientes = pasos.filter((p) => !p.hecho && !omitidos.includes(p.id));
  if (!pendientes.length && !omitidos.length) return null;
  return (
    <section className="form-section">
      <div className="flex items-center justify-between gap-3">
        <h2>Tu página está al {pct}%</h2>
        {omitidos.length > 0 && <button type="button" className="text-[10px] text-muted-foreground underline" onClick={() => guardar([])}>Volver a mostrar lo que dejé así</button>}
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
      </div>
      {pendientes.length === 0 ? (
        <p className="mt-4 text-xs text-muted-foreground">¡Listo! Tu página está completa.</p>
      ) : (
        <ul className="mt-4 divide-y rounded-md border">
          {pendientes.slice(0, 3).map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-xs">
              <span className="min-w-0 flex-1">{p.texto}</span>
              <span className="flex gap-2">
                <Button type="button" size="sm" onClick={() => go(p.ir)}>Agregar</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => guardar([...omitidos, p.id])}>Dejar así</Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[10px] text-muted-foreground">Nada es obligatorio: si algo no aplica a tu local, tocá «Dejar así».</p>
    </section>
  );
}

/** Lo que cuentan las visitas, en frases simples. */
function Datos({ dias }: { dias: { fecha: string; cantidad: number }[] }) {
  const frases = useMemo(() => {
    const total = suma(dias);
    if (total < 10) return [];
    const porDia = Array<number>(7).fill(0);
    for (const d of dias) porDia[new Date(`${d.fecha}T12:00:00Z`).getUTCDay()]! += d.cantidad;
    const mejor = porDia.indexOf(Math.max(...porDia));
    const peor = porDia.indexOf(Math.min(...porDia));
    const out = [`Tus visitas llegan más los ${NOMBRE_DIA[mejor]!.toLowerCase()} (${Math.round((porDia[mejor]! / total) * 100)}% del total de los últimos 30 días).`];
    if (porDia[peor]! < porDia[mejor]! / 2) out.push(`Los ${NOMBRE_DIA[peor]!.toLowerCase()} son tu día más tranquilo: ideal para una promo que lo levante.`);
    return out;
  }, [dias]);
  if (!frases.length) return null;
  return (
    <section className="form-section">
      <h2>Lo que muestran tus visitas</h2>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted-foreground">{frases.map((f) => <li key={f}>{f}</li>)}</ul>
    </section>
  );
}

// ---------- herramientas para imprimir y compartir ----------
const esClaro = (hex: string) => {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.62;
};
function lineas(ctx: CanvasRenderingContext2D, texto: string, ancho: number) {
  const out: string[] = [];
  let actual = "";
  for (const palabra of texto.split(/\s+/)) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (ctx.measureText(prueba).width > ancho && actual) { out.push(actual); actual = palabra; } else actual = prueba;
  }
  if (actual) out.push(actual);
  return out;
}
function descargar(canvas: HTMLCanvasElement, nombre: string) {
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = nombre;
  a.click();
}

function Herramientas({ local, form }: { local: Local; form: LocalInput }) {
  const v = form.config_visual;
  const acento = /^#[0-9a-f]{6}$/i.test(v.acento) ? v.acento : "#111111";
  const tinta = esClaro(acento) ? "#111111" : "#ffffff";
  const fuente = "700 {px} Inter, system-ui, sans-serif";
  const f = (px: number) => fuente.replace("{px}", String(px));
  const novedad = v.promo.activo && v.promo.texto.trim();

  const cartel = async () => {
    try {
      const QR = await import("qrcode");
      const qr = new Image();
      qr.src = await QR.toDataURL(localLink(local.slug), { width: 900, margin: 1, errorCorrectionLevel: "H" });
      await qr.decode();
      const c = document.createElement("canvas");
      c.width = 1240; c.height = 1754;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = acento; ctx.fillRect(0, 0, c.width, 300);
      ctx.fillStyle = tinta; ctx.textAlign = "center";
      ctx.font = f(84);
      lineas(ctx, form.nombre, 1000).slice(0, 2).forEach((l, i) => ctx.fillText(l, 620, 150 + i * 96));
      ctx.fillStyle = "#111111"; ctx.font = f(64);
      ctx.fillText("Escaneá y mirá todo", 620, 450);
      ctx.font = f(40); ctx.fillStyle = "#555555";
      ctx.fillText("Horarios, turnos, ubicación y más", 620, 520);
      ctx.drawImage(qr, 170, 600, 900, 900);
      ctx.font = f(34); ctx.fillStyle = "#555555";
      ctx.fillText(localLink(local.slug).replace(/^https?:\/\//, ""), 620, 1600);
      descargar(c, `cartel-qr-${local.slug}.png`);
    } catch {
      toast.error("No pudimos armar el cartel. Volvé a intentar.");
    }
  };

  const imagenNovedad = () => {
    const c = document.createElement("canvas");
    c.width = 1080; c.height = 1080;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = acento; ctx.fillRect(0, 0, 1080, 1080);
    ctx.fillStyle = tinta; ctx.textAlign = "center";
    ctx.font = f(40); ctx.globalAlpha = 0.85;
    ctx.fillText(form.nombre.toUpperCase(), 540, 150);
    ctx.globalAlpha = 1; ctx.font = f(92);
    const ls = lineas(ctx, v.promo.texto.trim(), 880).slice(0, 6);
    const alto = 110, y0 = 540 - ((ls.length - 1) * alto) / 2;
    ls.forEach((l, i) => ctx.fillText(l, 540, y0 + i * alto));
    ctx.font = f(36); ctx.globalAlpha = 0.85;
    if (v.promo.vence) ctx.fillText(`Hasta el ${v.promo.vence.split("-").reverse().join("/")}`, 540, 900);
    ctx.fillText(localLink(local.slug).replace(/^https?:\/\//, ""), 540, 980);
    descargar(c, `novedad-${local.slug}.png`);
  };

  const compartir = `${v.promo.texto.trim()}\n${localLink(local.slug)}`;
  return (
    <section className="form-section">
      <h2>Para promocionar tu local</h2>
      <p className="section-caption">Material listo para imprimir o compartir, con los colores de tu página.</p>
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" onClick={() => void cartel()}><QrCode /><Download />Cartel con QR para imprimir</Button>
        <Button type="button" variant="outline" disabled={!novedad} onClick={imagenNovedad}><Download />Imagen de tu novedad</Button>
        <Button asChild variant="outline" size="default" disabled={!novedad}>
          <a href={`https://wa.me/?text=${encodeURIComponent(compartir)}`} target="_blank" rel="noopener noreferrer" aria-disabled={!novedad}><Share2 />Compartir por WhatsApp</a>
        </Button>
      </div>
      {!novedad && <p className="mt-3 text-[10px] text-muted-foreground">Activá una novedad en «Contenido» para generar la imagen y compartirla.</p>}
    </section>
  );
}
