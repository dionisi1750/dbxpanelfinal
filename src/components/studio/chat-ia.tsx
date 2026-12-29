import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, Eye, Maximize2, Minimize2, Paperclip, Send, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "../ui/button";
import { MiniPage } from "../mini-page";
import * as api from "@/lib/api";
import { aplicarAcciones, type Accion } from "@/lib/acciones";
import { anunciaCambio, decidir, pideAplicar } from "@/lib/conversar";
import { ACEPTA, prepararAdjunto } from "@/lib/adjuntos";
import type { Adjunto } from "@/lib/ia";
import { toast } from "sonner";
import { PROMO, accionesRapidas, resumenSemanal } from "@/lib/dinamicas";
import type { Visitas } from "@/lib/ia";
import type { LocalInput } from "@/lib/types";

const sinMovimiento = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Escribe el texto letra por letra. Los textos largos avanzan de a varias letras para no hacer esperar. */
export function Tipeo({ texto, ms = 18, alAvanzar }: { texto: string; ms?: number; alAvanzar?: () => void }) {
  const [n, setN] = useState(sinMovimiento() ? texto.length : 0);
  useEffect(() => {
    if (sinMovimiento()) { setN(texto.length); return; }
    setN(0);
    const paso = Math.max(1, Math.ceil(texto.length / 300));
    const t = window.setInterval(() => setN((x) => { if (x >= texto.length) window.clearInterval(t); return Math.min(texto.length, x + paso); }), ms);
    return () => window.clearInterval(t);
  }, [texto, ms]);
  useEffect(() => { alAvanzar?.(); }, [n, alAvanzar]);
  return <>{texto.slice(0, n)}{n < texto.length && <span className="ai-caret" aria-hidden="true" />}</>;
}

const FRASES = ["Pensando", "Elucubrando", "Leyendo tu página", "Maquinando ideas", "Atando cabos", "Mezclando colores", "Puliendo detalles", "Buscando la mejor forma", "Casi listo"];

/** Indicador de espera: la frase va rotando para que se note que sigue trabajando. */
function Pensando({ alAvanzar }: { alAvanzar: () => void }) {
  const [i, setI] = useState(() => 1 + Math.floor(Math.random() * (FRASES.length - 1)));
  useEffect(() => {
    alAvanzar();
    // La frase cambia aunque Windows tenga las animaciones apagadas: es texto, no movimiento.
    const t = window.setInterval(() => setI((x) => (x + 1) % FRASES.length), 900);
    return () => window.clearInterval(t);
  }, [alAvanzar]);
  return (
    <div role="status" className="ai-pop w-fit space-y-2 rounded-md bg-surface px-3 py-2 text-muted-foreground">
      <div className="flex items-center gap-2">
        <Sparkles className="size-4 animate-spin text-primary [animation-duration:2.4s] motion-reduce:animate-none" />
        <span key={i} className="ai-pop animate-pulse motion-reduce:animate-none">{FRASES[i]}</span>
        <span className="flex gap-1" aria-hidden="true">
          {[0, 150, 300].map((d) => <span key={d} className="size-1.5 animate-bounce rounded-full bg-primary motion-reduce:animate-none" style={{ animationDelay: `${d}ms` }} />)}
        </span>
      </div>
      <div aria-hidden="true" className="space-y-1">
        <div className="h-1.5 w-40 animate-pulse rounded-full bg-muted-foreground/25 motion-reduce:animate-none" />
        <div className="h-1.5 w-28 animate-pulse rounded-full bg-muted-foreground/25 [animation-delay:250ms] motion-reduce:animate-none" />
      </div>
    </div>
  );
}

interface Mensaje {
  id: number; rol: "yo" | "ia"; texto: string;
  cambios?: string[]; avisos?: string[]; acciones?: Accion[]; sugerencias?: string[];
  estado?: "pendiente" | "aplicado" | "descartado";
}

const normal = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\W+/g, " ").trim();
const leer = (clave: string | null): Mensaje[] => {
  if (!clave) return [];
  try { const x = JSON.parse(localStorage.getItem(clave) ?? "[]"); return Array.isArray(x) ? x : []; } catch { return []; }
};

interface Props {
  local: LocalInput;
  onCambio: (l: LocalInput) => void;
  /** true: propone y espera «Aplicar». false: aplica directo sobre una vista previa (asistente guiado). */
  confirmar: boolean;
  saludo: string;
  clave?: string | null;
  visitas?: Visitas | undefined;
  onVariante?: (() => void) | undefined;
  inicial?: LocalInput | undefined;
  /** Solo admin: ayuda para vender DBX, sin tocar la página. */
  vendedor?: boolean;
  resumenTexto?: string | undefined;
}

export function Conversacion({ local, onCambio, confirmar, saludo, clave = null, visitas, onVariante, inicial, vendedor = false, resumenTexto }: Props) {
  const [copiado, setCopiado] = useState(0);
  const [adjunto, setAdjunto] = useState<Adjunto | null>(null);
  const [mensajes, setMensajes] = useState<Mensaje[]>(() => leer(clave));
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const [nuevo, setNuevo] = useState(0);
  const [viendo, setViendo] = useState(0);
  const ocupado = useRef(false);
  const caja = useRef<HTMLDivElement>(null);
  const actual = useRef(local);
  actual.current = local;
  const bajar = useRef(() => { const c = caja.current; if (c) c.scrollTop = c.scrollHeight; }).current;

  useEffect(() => {
    if (!clave) return;
    try { localStorage.setItem(clave, JSON.stringify(mensajes.slice(-30))); } catch { /* sin espacio: la charla queda solo en memoria */ }
  }, [mensajes, clave]);
  useEffect(bajar, [mensajes, pensando, viendo, bajar]);

  const agregar = (...m: Mensaje[]) => setMensajes((x) => [...x, ...m]);
  const cambiar = (l: LocalInput) => { actual.current = l; onCambio(l); };

  const enviar = async (t: string) => {
    const archivo = adjunto;
    const msg = t.trim() || (archivo ? "Analizá este archivo" : "");
    if (!msg || ocupado.current) return;
    setAdjunto(null);
    setTexto("");
    const id = Date.now();
    const mio: Mensaje = { id, rol: "yo", texto: archivo ? `📎 ${archivo.nombre}\n${msg}` : msg };
    const anterior = [...mensajes].reverse().find((m) => m.rol === "yo");
    const ultimo = mensajes[mensajes.length - 1];
    if (!archivo && anterior && normal(anterior.texto) === normal(msg) && (ultimo?.estado === "pendiente" || ultimo?.estado === "aplicado") && !/\b(mas|menos|otra|de nuevo)\b/.test(normal(msg))) {
      setNuevo(id + 1);
      agregar(mio, { id: id + 1, rol: "ia", texto: ultimo.estado === "pendiente" ? "Ya te preparé ese cambio: tocá «Aplicar» en la propuesta de arriba." : "Ese cambio ya lo hice. Si querés más, pedímelo con «un poco más»." });
      return;
    }
    const aplicarYa = !archivo && confirmar && pideAplicar(msg);
    const pendiente = aplicarYa ? [...mensajes].reverse().find((m) => m.estado === "pendiente") : undefined;
    if (pendiente) {
      resolver(pendiente, true);
      setNuevo(id + 1);
      agregar(mio, { id: id + 1, rol: "ia", texto: "Listo, apliqué el cambio en la vista previa. Tocá «Guardar» para publicarlo." });
      return;
    }
    ocupado.current = true; setPensando(true); agregar(mio);
    try {
      const historial = mensajes.slice(-12).map((m) => ({ rol: m.rol, texto: [m.texto, m.cambios?.length ? `[Cambios ${m.estado ?? ""}: ${m.cambios.join("; ")}]` : m.rol === "ia" ? "[Sin cambios en la página]" : ""].join(" ").trim() }));
      // Un mínimo de espera para que el indicador se llegue a ver.
      const [d] = await Promise.all([decidir(msg, actual.current, historial, visitas, vendedor, archivo ?? undefined), new Promise((listo) => window.setTimeout(listo, 1800))]);
      const r: Mensaje = { id: id + 1, rol: "ia", texto: d.respuesta, sugerencias: d.sugerencias };
      if (d.acciones.some((a) => a.t === "variante") && onVariante) { onVariante(); return; }
      if (d.acciones.length === 1 && d.acciones[0]!.t === "variante") r.texto = "Para una propuesta completamente distinta tocá «Armá tu página con el asistente».";
      else if (d.acciones.some((a) => a.t === "reset")) {
        if (inicial) { cambiar(inicial); r.texto = "Volví al diseño que te propuse."; }
        else r.texto = confirmar ? "Para volver atrás usá «Deshacer» o «Volver al diseño anterior», o salí sin guardar." : r.texto;
      } else if (d.acciones.length) {
        const res = aplicarAcciones(actual.current, d.acciones);
        r.avisos = res.avisos;
        if (res.cambios.length) {
          r.cambios = res.cambios; r.acciones = d.acciones;
          const directo = !confirmar || aplicarYa;
          r.estado = directo ? "aplicado" : "pendiente";
          r.texto = r.texto || (directo ? "Listo, mirá la vista previa." : "Esto es lo que cambiaría:");
          if (directo) cambiar(res.local);
        } else if (!res.avisos.length) r.texto = "Eso ya está así, no hizo falta cambiar nada.";
        else r.texto = "No cambié nada:";
      } else if (!vendedor && anunciaCambio(r.texto)) {
        r.sugerencias = [];
        r.texto = "No cambié nada en tu página. Puede que eso no se pueda hacer desde el chat (la agenda de turnos, por ejemplo, va en la pestaña «Turnos») o que me falte el dato exacto. Decime en una frase qué querés cambiar.";
      }
      // Con una propuesta pendiente todavía no se hizo nada, diga lo que diga la IA.
      if (r.estado === "pendiente" && anunciaCambio(r.texto)) r.texto = "Esto es lo que cambiaría. Todavía no está hecho: tocá «Aplicar».";
      if (r.texto || r.avisos?.length) { setNuevo(r.id); agregar(r); }
    } finally {
      ocupado.current = false; setPensando(false);
    }
  };

  const resolver = (m: Mensaje, aplicar: boolean) => {
    if (m.estado !== "pendiente") return;
    let avisos = m.avisos ?? [];
    let estado: Mensaje["estado"] = "descartado";
    if (aplicar) {
      const res = aplicarAcciones(actual.current, m.acciones ?? []);
      if (res.cambios.length) cambiar(res.local); else avisos = ["Eso ya estaba así."];
      estado = "aplicado";
    }
    setViendo(0);
    setMensajes((x) => x.map((y) => (y.id === m.id ? { ...y, estado, avisos } : y)));
  };

  const ultimas = mensajes[mensajes.length - 1]?.sugerencias;
  const rapidas = accionesRapidas(local, vendedor);
  const chips = [...(ultimas ?? []).map((s) => ({ etiqueta: s, mensaje: s })), ...rapidas].filter((x, i, l) => l.findIndex((y) => y.etiqueta === x.etiqueta) === i).slice(0, ultimas?.length ? 5 : rapidas.length);
  const copiar = (m: Mensaje) => { void navigator.clipboard?.writeText(m.texto).then(() => setCopiado(m.id)).catch(() => {}); };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div ref={caja} className="chat-mensajes min-h-0 flex-1 space-y-2 overflow-y-auto pr-1 text-xs" aria-live="polite">
        <div className="max-w-[92%] rounded-md bg-surface px-3 py-2">{saludo}</div>
        {resumenTexto && !vendedor && (
          <div className="ai-pop max-w-[95%] space-y-2 rounded-md border bg-surface px-3 py-2">
            <p><strong>Tu semana.</strong> {resumenTexto}</p>
            <Button type="button" size="sm" variant="outline" disabled={pensando} onClick={() => void enviar(PROMO.mensaje)}><Sparkles />{PROMO.etiqueta}</Button>
          </div>
        )}
        {mensajes.map((m) => m.rol === "yo" ? (
          <p key={m.id} className="ai-pop ml-auto w-fit max-w-[90%] whitespace-pre-wrap rounded-md bg-primary px-3 py-2 text-primary-foreground">{m.texto}</p>
        ) : (
          <div key={m.id} className="ai-pop max-w-[95%] space-y-2 rounded-md bg-surface px-3 py-2">
            {m.texto && <p className="whitespace-pre-wrap">{m.id === nuevo ? <Tipeo texto={m.texto} ms={10} alAvanzar={bajar} /> : m.texto}</p>}
            {m.cambios && <ul className="list-disc space-y-1 pl-4">{m.cambios.map((c, i) => <li key={c} className="ai-pop break-words" style={{ animationDelay: `${i * 120}ms`, animationFillMode: "both" }}>{c}</li>)}</ul>}
            {m.avisos?.map((a) => <p key={a} className="text-muted-foreground">⚠ {a}</p>)}
            {m.estado === "pendiente" && confirmar && (
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={() => resolver(m, true)}><Check />Aplicar</Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setViendo(viendo === m.id ? 0 : m.id)}><Eye />{viendo === m.id ? "Ocultar" : "Ver antes"}</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => resolver(m, false)}>Descartar</Button>
              </div>
            )}
            {viendo === m.id && <div className="phone-frame" style={{ zoom: 0.8 }}><MiniPage local={aplicarAcciones(local, m.acciones ?? []).local} preview /></div>}
            {confirmar && m.estado === "aplicado" && <p className="text-muted-foreground">✓ Aplicado en la vista previa. Para publicarlo tocá «Guardar».</p>}
            {m.texto.length > 90 && <button type="button" className="flex items-center gap-1 text-[11px] text-muted-foreground" onClick={() => copiar(m)}><Copy className="size-3" />{copiado === m.id ? "Copiado" : "Copiar texto"}</button>}
            {m.estado === "descartado" && <p className="text-muted-foreground">Descartado.</p>}
          </div>
        ))}
        {pensando && <Pensando alAvanzar={bajar} />}
      </div>
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((s) => <button key={s.etiqueta} type="button" disabled={pensando} onClick={() => void enviar(s.mensaje)} className="rounded-full border px-2.5 py-1 text-[11px] transition hover:bg-surface">{s.etiqueta}</button>)}
        </div>
      )}
      {/* No es un <form>: este chat puede quedar dentro del formulario del local. */}
      {adjunto && (
        <p className="flex items-center gap-2 rounded-md border bg-surface px-2 py-1 text-[11px]">
          <Paperclip className="size-3 shrink-0" /><span className="truncate">{adjunto.nombre}</span>
          <span className="text-muted-foreground">Se envía a Google: sin caras, documentos ni datos de clientes.</span>
          <button type="button" className="ml-auto" aria-label="Quitar archivo" onClick={() => setAdjunto(null)}><X className="size-3" /></button>
        </p>
      )}
      <div className="flex gap-2">
        <label className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-md border transition hover:bg-surface" title="Adjuntar foto, PDF o texto">
          <Paperclip className="size-4" /><span className="sr-only">Adjuntar archivo</span>
          <input type="file" accept={ACEPTA} className="sr-only" disabled={pensando} onChange={(e) => {
            const f = e.target.files?.[0]; e.target.value = "";
            if (f) prepararAdjunto(f).then(setAdjunto).catch((x: unknown) => toast.error(x instanceof Error ? x.message : "No pude leer el archivo."));
          }} />
        </label>
        <textarea className="field-input flex-1 resize-none" rows={2} maxLength={600} value={texto} aria-label="Escribile al asistente" placeholder="Preguntame o pedí un cambio…"
          onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void enviar(texto); } }} />
        <Button type="button" size="icon" aria-label="Enviar" disabled={(!texto.trim() && !adjunto) || pensando} onClick={() => void enviar(texto)}><Send /></Button>
      </div>
      {clave && mensajes.length > 0 && <button type="button" className="flex items-center gap-1 self-start text-[10px] text-muted-foreground" onClick={() => setMensajes([])}><Trash2 className="size-3" />Borrar conversación</button>}
    </div>
  );
}

export const ABRIR_CHAT = "dbx:abrir-chat";

/** Botón flotante con el chat, disponible en cualquier pestaña del editor (admin y cliente). */
export function ChatFlotante({ local, localId, onCambio, cliente = false }: { local: LocalInput; localId?: string | undefined; onCambio: (l: LocalInput) => void; cliente?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const stats = useQuery({ queryKey: ["chat-stats", localId], queryFn: () => api.getStats(localId!), enabled: abierto && Boolean(localId), retry: false });
  useEffect(() => {
    const abrir = () => setAbierto(true);
    window.addEventListener(ABRIR_CHAT, abrir);
    return () => window.removeEventListener(ABRIR_CHAT, abrir);
  }, []);
  const [grande, setGrande] = useState(() => { try { return localStorage.getItem("dbx-chat-grande") === "1"; } catch { return false; } });
  const agrandar = () => setGrande((g) => { try { localStorage.setItem("dbx-chat-grande", g ? "0" : "1"); } catch { /* se recuerda solo en esta visita */ } return !g; });
  const [vendedor, setVendedor] = useState(false);
  const semana = stats.data ? resumenSemanal(stats.data.porDia, local) : undefined;
  // Se dibuja en <body>: así queda fijo en la pantalla aunque algún contenedor del panel tenga animaciones o transformaciones.
  return createPortal(!abierto ? (
    <Button type="button" size="lg" className="fixed bottom-20 right-4 z-40 h-14 rounded-full px-6 text-base shadow-2xl ring-2 ring-background" onClick={() => setAbierto(true)}>
      <span aria-hidden="true" className="absolute inset-0 animate-ping rounded-full bg-primary opacity-20 [animation-duration:2.5s] motion-reduce:hidden" />
      <Sparkles />Chat con IA
    </Button>
  ) : (
    <section aria-label="Chat con IA" onKeyDown={(e) => { if (e.key === "Escape") setAbierto(false); }}
      className={`ai-pop fixed inset-x-2 bottom-2 top-16 z-40 flex flex-col gap-2 rounded-xl border bg-background p-3 shadow-2xl sm:left-auto sm:right-4 sm:top-auto ${grande ? "sm:h-[92vh] sm:w-[min(820px,calc(100vw-2rem))] [&_.chat-mensajes]:text-base [&_textarea]:text-base" : "sm:h-[min(720px,85vh)] sm:w-[440px] [&_.chat-mensajes]:text-sm"}`}>
      <header className="flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="size-4" />Tu asistente</p>
        <div className="flex gap-1">
          {!cliente && <Button type="button" size="sm" variant={vendedor ? "default" : "outline"} aria-pressed={vendedor} onClick={() => setVendedor((x) => !x)}>Modo vendedor</Button>}
          <Button type="button" variant="ghost" size="icon" className="max-sm:hidden" aria-label={grande ? "Achicar el chat" : "Agrandar el chat"} title={grande ? "Achicar" : "Agrandar"} aria-pressed={grande} onClick={agrandar}>{grande ? <Minimize2 /> : <Maximize2 />}</Button>
          <Button type="button" variant="ghost" size="icon" aria-label="Cerrar el chat" onClick={() => setAbierto(false)}><X /></Button>
        </div>
      </header>
      <div className="min-h-0 flex-1">
        <Conversacion local={local} onCambio={onCambio} confirmar vendedor={vendedor} resumenTexto={semana} clave={localId ? `dbx-chat-v2-${cliente ? "cliente-" : ""}${localId}` : null}
          visitas={stats.data ? { total: stats.data.total, ultimos30: stats.data.last30Days } : undefined}
          saludo="Hola. Puedo cambiar tu página conversando y darte ideas para tu negocio. Antes de aplicar un cambio te lo muestro." />
      </div>
    </section>
  ), document.body);
}
