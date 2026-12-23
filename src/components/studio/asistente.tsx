import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, RefreshCw, ScanSearch, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { applyVisualDesign } from "@/lib/mini-utils";
import { extraerPaleta, type Paleta } from "@/lib/palette";
import { AMBIENTES, MOVIMIENTOS, OBJETIVOS, RUBROS, generarDiseno, paletaSinLogo, type Respuestas, type Resultado } from "@/lib/asistente";
import type { LocalInput } from "@/lib/types";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const sinMovimiento = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
type Opcion = { id: string; nombre: string; desc?: string };
const PREGUNTAS: { clave: keyof Omit<Respuestas, "variante">; titulo: string; ayuda: string; opciones: Opcion[] }[] = [
  { clave: "rubro", titulo: "¿A qué se dedica el local?", ayuda: "Cada rubro pide un estilo distinto.", opciones: RUBROS },
  { clave: "ambiente", titulo: "¿Qué ambiente querés transmitir?", ayuda: "Define colores, formas y tipografía.", opciones: AMBIENTES },
  { clave: "objetivo", titulo: "¿Qué querés que haga la gente al entrar?", ayuda: "Lo más importante va primero.", opciones: OBJETIVOS },
  { clave: "movimiento", titulo: "¿Cuánta animación querés?", ayuda: "La ajusto para que combine con el ambiente.", opciones: MOVIMIENTOS },
];

/** Escribe el texto letra por letra, como un asistente que está pensando. */
function Tipeo({ texto, ms = 18 }: { texto: string; ms?: number }) {
  const [n, setN] = useState(sinMovimiento() ? texto.length : 0);
  useEffect(() => {
    if (sinMovimiento()) { setN(texto.length); return; }
    setN(0);
    const t = window.setInterval(() => setN((x) => (x >= texto.length ? x : x + 1)), ms);
    return () => window.clearInterval(t);
  }, [texto, ms]);
  return <>{texto.slice(0, n)}{n < texto.length && <span className="ai-caret" aria-hidden="true" />}</>;
}

/**
 * Asistente guiado: pregunta lo justo, analiza el logo y arma un diseño completo explicando cada decisión.
 * `cliente` activa la versión de cara al cliente final: más animada y más persuasiva.
 */
export function Asistente({ form, onChange, cliente = false }: { form: LocalInput; onChange: (v: LocalInput) => void; cliente?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [paso, setPaso] = useState(0);
  const [resp, setResp] = useState<Partial<Respuestas>>({});
  const [fase, setFase] = useState<"preguntas" | "pensando" | "listo">("preguntas");
  const [lineas, setLineas] = useState<string[]>([]);
  const [actual, setActual] = useState("");
  const [total, setTotal] = useState(11);
  const [colores, setColores] = useState<string[]>([]);
  const [res, setRes] = useState<Resultado | null>(null);
  const [variante, setVariante] = useState(0);
  const datos = useRef<{ paleta: Paleta; conLogo: boolean } | null>(null);
  const vivo = useRef(false);

  const abrir = () => { vivo.current = true; setPaso(0); setResp({}); setFase("preguntas"); setLineas([]); setActual(""); setColores([]); setRes(null); setVariante(0); setAbierto(true); };
  const cerrar = () => { vivo.current = false; setAbierto(false); };
  const completas = (r: Partial<Respuestas>): r is Omit<Respuestas, "variante"> => Boolean(r.rubro && r.ambiente && r.objetivo && r.movimiento);
  const elegir = (clave: string, id: string) => { setResp((p) => ({ ...p, [clave]: id })); setPaso((n) => n + 1); };

  const correr = async (src: Blob | null, v = 0) => {
    if (!completas(resp)) return;
    setFase("pensando"); setLineas([]); setActual(""); setColores([]);
    let conLogo = Boolean(src);
    let paleta: Paleta;
    try { paleta = src ? await extraerPaleta(src) : paletaSinLogo(resp.ambiente); }
    catch { toast.error("No pudimos leer ese logo. Sigo sin él."); paleta = paletaSinLogo(resp.ambiente); conLogo = false; }
    datos.current = { paleta, conLogo };
    const r = generarDiseno(paleta, { ...resp, variante: v }, form, conLogo);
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
    setVariante(v); setRes(r); setFase("listo");
  };
  const usarLogoCargado = async () => {
    try {
      const r = await fetch(form.logo_url);
      if (!r.ok) throw new Error();
      await correr(await r.blob());
    } catch { toast.error("No pude abrir el logo cargado. Subilo de nuevo acá o seguí sin logo."); }
  };
  const otraVariante = async () => {
    if (!datos.current || !completas(resp)) return;
    const { paleta, conLogo } = datos.current;
    setFase("pensando"); setLineas([]); setActual("Buscando otra combinación que también encaje…");
    await sleep(1100);
    if (!vivo.current) return;
    const v = variante + 1;
    setActual(""); setRes(generarDiseno(paleta, { ...resp, variante: v }, form, conLogo)); setVariante(v); setFase("listo");
  };
  const aplicar = () => {
    if (!res) return;
    const cv = applyVisualDesign(form.config_visual, res.visual);
    onChange({
      ...form, diseno: res.plantilla, mensaje_bienvenida: res.bienvenida,
      config_visual: { ...cv, orden_secciones: res.visual.orden_secciones, textos: res.visual.textos, texto_boton_resena: res.visual.texto_boton_resena, separacion: res.visual.separacion },
    });
    toast.success(cliente ? "¡Listo! Mirá cómo quedó en la vista previa y tocá «Guardar cambios» para publicarlo." : "Diseño aplicado. Si no te convence, usá «Deshacer» arriba.");
    cerrar();
  };

  const pregunta = PREGUNTAS[paso];
  const enLogo = fase === "preguntas" && paso >= PREGUNTAS.length;
  const pct = fase === "listo" ? 100 : Math.round((lineas.length / total) * 100);
  return (
    <>
      {cliente ? (
        <section className="ai-glow rounded-xl bg-surface p-6">
          <p className="eyebrow mb-2 flex items-center gap-2"><Sparkles className="size-3.5" />Nuevo · Asistente de diseño</p>
          <h2 className="ai-shimmer font-display text-2xl font-semibold leading-tight">Tu página, rediseñada en un minuto</h2>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">Contame cómo es tu local, analizo tu logo y armo el diseño completo: colores, estilo, animaciones y orden de las tarjetas. Vos solo elegís si te gusta.</p>
          <ul className="mt-4 grid gap-2 text-xs sm:grid-cols-2">
            {["Saca los colores de tu logo", "Elige estilo y tipografía para tu rubro", "Ordena las tarjetas según lo que querés lograr", "Te explica cada decisión que toma"].map((t, i) => (
              <li key={t} className="ai-pop flex items-center gap-2" style={{ "--i": i } as React.CSSProperties}><Check className="size-3.5 text-success" />{t}</li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button type="button" size="lg" onClick={abrir}><Sparkles />Crear mi diseño</Button>
            <span className="text-[11px] text-muted-foreground">Sin costo · Podés deshacerlo antes de guardar</span>
          </div>
        </section>
      ) : (
        <section className="form-section">
          <h2>Asistente de diseño</h2>
          <p className="section-caption">Respondé 4 preguntas, analizo el logo y armo la página completa: colores, estilo, animaciones y orden. Te explico cada decisión.</p>
          <Button type="button" onClick={abrir}><Sparkles />Crear mi diseño</Button>
        </section>
      )}
      <Dialog open={abierto} onOpenChange={(o) => { if (!o) cerrar(); }}>
        <DialogContent className="max-h-[90vh] overflow-auto">
          <DialogHeader>
            <DialogTitle className={fase === "listo" && cliente ? "ai-shimmer" : undefined}>{fase === "listo" ? "Tu diseño está listo" : fase === "pensando" ? "Armando tu diseño…" : enLogo ? "Por último, el logo" : pregunta?.titulo}</DialogTitle>
            <DialogDescription>{fase === "preguntas" ? (enLogo ? "De ahí saco los colores de tu marca." : `Pregunta ${paso + 1} de ${PREGUNTAS.length + 1} · ${pregunta?.ayuda ?? ""}`) : fase === "pensando" ? "Esto toma unos segundos." : `Para ${form.nombre}. Revisá el resumen y aplicalo.`}</DialogDescription>
          </DialogHeader>
          {fase === "preguntas" && <div className="ai-track" aria-hidden="true"><div style={{ width: `${Math.round(((paso + 1) / (PREGUNTAS.length + 1)) * 100)}%` }} /></div>}

          {fase === "preguntas" && !enLogo && pregunta && (
            <div className="grid gap-2 sm:grid-cols-2">
              {pregunta.opciones.map((o, i) => (
                <button key={o.id} type="button" aria-pressed={resp[pregunta.clave] === o.id} onClick={() => elegir(pregunta.clave, o.id)} style={{ "--i": i } as React.CSSProperties} className="ai-pop rounded-md border p-3 text-left text-xs transition hover:-translate-y-0.5 hover:bg-surface aria-pressed:border-primary">
                  <strong className="block text-sm">{o.nombre}</strong>{o.desc && <span className="text-muted-foreground">{o.desc}</span>}
                </button>
              ))}
            </div>
          )}
          {enLogo && (
            <div className="space-y-3">
              {form.logo_url && <Button type="button" className="w-full" onClick={() => void usarLogoCargado()}><ScanSearch />Analizar el logo de {form.nombre}</Button>}
              <label className="block rounded-md border border-dashed p-4 text-center text-xs">
                Subir otro logo (PNG, JPG o WebP)
                <input type="file" accept="image/*" className="mt-2 block w-full text-xs" onChange={(e) => { const f = e.target.files?.[0]; if (f) void correr(f); }} />
              </label>
              <Button type="button" variant="ghost" className="w-full" onClick={() => void correr(null)}>Continuar sin logo</Button>
            </div>
          )}
          {fase === "preguntas" && paso > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => setPaso((n) => n - 1)}><ArrowLeft />Volver</Button>}

          {fase === "pensando" && (
            <div className="space-y-3 rounded-md border bg-surface p-4 font-mono text-xs" aria-live="polite">
              <div className="ai-track"><div style={{ width: `${pct}%` }} /></div>
              <ul className="space-y-2">
                {lineas.map((l, i) => (
                  <li key={`${i}-${l}`} className="flex items-center gap-2"><Check className="size-3.5 shrink-0 text-success" />{l}</li>
                ))}
                {actual && <li className="flex items-start gap-2"><span className="mt-0.5 size-3.5 shrink-0 animate-pulse rounded-full bg-primary/60" /><span><Tipeo texto={actual} /></span></li>}
              </ul>
              {colores.length > 0 && (
                <div className="flex gap-2 pt-1">{colores.map((c, i) => <span key={c} className="ai-pop size-8 rounded-full border" style={{ background: c, "--i": i } as React.CSSProperties} title={c} />)}</div>
              )}
              <div className="ai-scan" />
            </div>
          )}

          {fase === "listo" && res && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {res.colores.map((c, i) => <span key={c} className="ai-pop size-7 rounded-full border" style={{ background: c, "--i": i } as React.CSSProperties} title={c} />)}
                <span className="ml-2 text-xs text-muted-foreground">Estilo: <strong className="text-foreground">{res.plantilla}</strong></span>
              </div>
              {cliente && <p className="ai-pop text-xs text-muted-foreground" style={{ "--i": 2 } as React.CSSProperties}>Analicé {res.colores.length} color{res.colores.length > 1 ? "es" : ""}, evalué 12 estilos y tomé {res.explicacion.length} decisiones para {form.nombre}.</p>}
              <ul className="space-y-2 text-xs">
                {res.explicacion.map((e, i) => <li key={e.titulo} className="ai-pop rounded-md border p-3" style={{ "--i": i + 3 } as React.CSSProperties}><strong>{e.titulo}.</strong> <span className="text-muted-foreground">{e.detalle}</span></li>)}
              </ul>
              {res.pendientes.length > 0 && (
                <div className="ai-pop rounded-md border bg-surface p-3 text-xs" style={{ "--i": res.explicacion.length + 3 } as React.CSSProperties}>
                  <p className="mb-1 font-medium">Para que quede todavía mejor, completá:</p>
                  <ul className="list-disc space-y-1 pl-5 text-muted-foreground">{res.pendientes.map((p) => <li key={p}>{p}</li>)}</ul>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={aplicar}><Check />{cliente ? "Aplicar a mi página" : "Aplicar diseño"}</Button>
                <Button type="button" variant="outline" onClick={() => void otraVariante()}><RefreshCw />Probar otra variante</Button>
                <Button type="button" variant="ghost" onClick={abrir}>Empezar de nuevo</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
