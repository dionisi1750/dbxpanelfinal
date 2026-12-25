import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Eye, Send, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "../ui/button";
import { MiniPage } from "../mini-page";
import * as api from "@/lib/api";
import { aplicarAcciones, type Accion } from "@/lib/acciones";
import { decidir } from "@/lib/conversar";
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

interface Mensaje {
  id: number; rol: "yo" | "ia"; texto: string;
  cambios?: string[]; avisos?: string[]; acciones?: Accion[]; sugerencias?: string[];
  estado?: "pendiente" | "aplicado" | "descartado";
}

const INICIALES = ["¿Qué hago si tengo pocas visitas?", "Dame ideas de promos", "Hacé la página más elegante", "Letras más grandes"];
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
}

export function Conversacion({ local, onCambio, confirmar, saludo, clave = null, visitas, onVariante, inicial }: Props) {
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
    const msg = t.trim();
    if (!msg || ocupado.current) return;
    setTexto("");
    const id = Date.now();
    const mio: Mensaje = { id, rol: "yo", texto: msg };
    const anterior = [...mensajes].reverse().find((m) => m.rol === "yo");
    const ultimo = mensajes[mensajes.length - 1];
    if (anterior && normal(anterior.texto) === normal(msg) && (ultimo?.estado === "pendiente" || ultimo?.estado === "aplicado") && !/\b(mas|menos|otra|de nuevo)\b/.test(normal(msg))) {
      setNuevo(id + 1);
      agregar(mio, { id: id + 1, rol: "ia", texto: ultimo.estado === "pendiente" ? "Ya te preparé ese cambio: tocá «Aplicar» en la propuesta de arriba." : "Ese cambio ya lo hice. Si querés más, pedímelo con «un poco más»." });
      return;
    }
    ocupado.current = true; setPensando(true); agregar(mio);
    try {
      const historial = mensajes.slice(-12).map((m) => ({ rol: m.rol, texto: [m.texto, m.cambios?.length ? `[Cambios ${m.estado ?? ""}: ${m.cambios.join("; ")}]` : ""].join(" ").trim() }));
      const d = await decidir(msg, actual.current, historial, visitas);
      const r: Mensaje = { id: id + 1, rol: "ia", texto: d.respuesta, sugerencias: d.sugerencias };
      if (d.acciones.some((a) => a.t === "variante") && onVariante) { onVariante(); return; }
      if (d.acciones.length === 1 && d.acciones[0]!.t === "variante") r.texto = "Para una propuesta completamente distinta tocá «Hablar con el asistente».";
      else if (d.acciones.some((a) => a.t === "reset")) {
        if (inicial) { cambiar(inicial); r.texto = "Volví al diseño que te propuse."; }
        else r.texto = confirmar ? "Para volver atrás usá «Deshacer» o «Volver al diseño anterior», o salí sin guardar." : r.texto;
      } else if (d.acciones.length) {
        const res = aplicarAcciones(actual.current, d.acciones);
        r.avisos = res.avisos;
        if (res.cambios.length) {
          r.cambios = res.cambios; r.acciones = d.acciones;
          r.estado = confirmar ? "pendiente" : "aplicado";
          r.texto = r.texto || (confirmar ? "Esto es lo que cambiaría:" : "Listo, mirá la vista previa.");
          if (!confirmar) cambiar(res.local);
        } else if (!res.avisos.length) r.texto = "Eso ya está así, no hizo falta cambiar nada.";
        else r.texto = "";
      }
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
  const chips = mensajes.length ? (ultimas ?? []) : INICIALES;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div ref={caja} className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1 text-xs" aria-live="polite">
        <div className="max-w-[92%] rounded-md bg-surface px-3 py-2">{saludo}</div>
        {mensajes.map((m) => m.rol === "yo" ? (
          <p key={m.id} className="ml-auto w-fit max-w-[90%] whitespace-pre-wrap rounded-md bg-primary px-3 py-2 text-primary-foreground">{m.texto}</p>
        ) : (
          <div key={m.id} className="max-w-[95%] space-y-2 rounded-md bg-surface px-3 py-2">
            {m.texto && <p className="whitespace-pre-wrap">{m.id === nuevo ? <Tipeo texto={m.texto} ms={10} alAvanzar={bajar} /> : m.texto}</p>}
            {m.cambios && <ul className="list-disc space-y-1 pl-4">{m.cambios.map((c) => <li key={c} className="break-words">{c}</li>)}</ul>}
            {m.avisos?.map((a) => <p key={a} className="text-muted-foreground">⚠ {a}</p>)}
            {m.estado === "pendiente" && confirmar && (
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={() => resolver(m, true)}><Check />Aplicar</Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setViendo(viendo === m.id ? 0 : m.id)}><Eye />{viendo === m.id ? "Ocultar" : "Ver antes"}</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => resolver(m, false)}>Descartar</Button>
              </div>
            )}
            {viendo === m.id && <div className="phone-frame" style={{ zoom: 0.8 }}><MiniPage local={aplicarAcciones(local, m.acciones ?? []).local} preview /></div>}
            {confirmar && m.estado === "aplicado" && <p className="text-muted-foreground">✓ Aplicado. Falta guardar para publicarlo.</p>}
            {m.estado === "descartado" && <p className="text-muted-foreground">Descartado.</p>}
          </div>
        ))}
        {pensando && <div className="w-fit rounded-md bg-surface px-3 py-2 text-muted-foreground">Pensando<span className="ai-caret" aria-hidden="true" /></div>}
      </div>
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((s) => <button key={s} type="button" disabled={pensando} onClick={() => void enviar(s)} className="rounded-full border px-2.5 py-1 text-[11px] transition hover:bg-surface">{s}</button>)}
        </div>
      )}
      {/* No es un <form>: este chat puede quedar dentro del formulario del local. */}
      <div className="flex gap-2">
        <textarea className="field-input flex-1 resize-none" rows={2} maxLength={600} value={texto} aria-label="Escribile al asistente" placeholder="Preguntame o pedí un cambio…"
          onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void enviar(texto); } }} />
        <Button type="button" size="icon" aria-label="Enviar" disabled={!texto.trim() || pensando} onClick={() => void enviar(texto)}><Send /></Button>
      </div>
      {clave && mensajes.length > 0 && <button type="button" className="flex items-center gap-1 self-start text-[10px] text-muted-foreground" onClick={() => setMensajes([])}><Trash2 className="size-3" />Borrar conversación</button>}
    </div>
  );
}

export const ABRIR_CHAT = "dbx:abrir-chat";

/** Botón flotante con el chat, disponible en cualquier pestaña del editor (admin y cliente). */
export function ChatFlotante({ local, localId, onCambio }: { local: LocalInput; localId?: string | undefined; onCambio: (l: LocalInput) => void }) {
  const [abierto, setAbierto] = useState(false);
  const stats = useQuery({ queryKey: ["chat-stats", localId], queryFn: () => api.getStats(localId!), enabled: abierto && Boolean(localId), retry: false });
  useEffect(() => {
    const abrir = () => setAbierto(true);
    window.addEventListener(ABRIR_CHAT, abrir);
    return () => window.removeEventListener(ABRIR_CHAT, abrir);
  }, []);
  if (!abierto) return (
    <Button type="button" size="lg" className="fixed bottom-20 right-4 z-40 rounded-full shadow-lg" onClick={() => setAbierto(true)}><Sparkles />Chat con IA</Button>
  );
  return (
    <section aria-label="Chat con IA" onKeyDown={(e) => { if (e.key === "Escape") setAbierto(false); }}
      className="fixed inset-x-2 bottom-2 top-16 z-40 flex flex-col gap-2 rounded-xl border bg-background p-3 shadow-2xl sm:left-auto sm:right-4 sm:top-auto sm:h-[min(640px,85vh)] sm:w-[400px]">
      <header className="flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="size-4" />Tu asistente</p>
        <Button type="button" variant="ghost" size="icon" aria-label="Cerrar el chat" onClick={() => setAbierto(false)}><X /></Button>
      </header>
      <div className="min-h-0 flex-1">
        <Conversacion local={local} onCambio={onCambio} confirmar clave={localId ? `dbx-chat-${localId}` : null}
          visitas={stats.data ? { total: stats.data.total, ultimos30: stats.data.last30Days } : undefined}
          saludo="Hola. Puedo cambiar tu página conversando y darte ideas para tu negocio. Antes de aplicar un cambio te lo muestro." />
      </div>
    </section>
  );
}
