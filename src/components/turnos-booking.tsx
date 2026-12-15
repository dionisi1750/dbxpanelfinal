import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, CheckCircle2, ChevronDown, Loader2, MessageCircle } from "lucide-react";
import { Button } from "./ui/button";
import * as api from "@/lib/api";
import { normalizeWhatsapp, whatsappLink } from "@/lib/whatsapp";
import {
  NOMBRE_DIA, NOMBRE_MES, TIPOS, ahoraAR, diaSemana, duracionDe, fechaLarga, fechasDisponibles, franjaTexto, horaCorta,
  horariosLibres, mensajeTurno, sumarDias, type TurnosConfig,
} from "@/lib/turnos";
import type { LocalInput } from "@/lib/types";

/** Sección "Pedir turno" de la mini página. No muestra nada si el local no tiene agenda. */
export function TurnosSection({ local, preview = false, previewConfig }: { local: LocalInput; preview?: boolean; previewConfig?: TurnosConfig | null | undefined }) {
  const remote = useQuery({
    queryKey: ["turnos-config", local.slug],
    queryFn: () => api.getTurnosConfigPublica(local.slug),
    enabled: !preview && Boolean(local.slug),
    staleTime: 60_000,
  });
  const cfg = preview ? (previewConfig && previewConfig.modo !== "off" ? previewConfig : null) : remote.data ?? null;
  if (!cfg) return null;
  const wa = normalizeWhatsapp(cfg.whatsapp || local.whatsapp).digits;

  if (cfg.modo === "whatsapp") {
    if (!wa) return null;
    const msg = `Hola ${local.nombre}! Quisiera ${TIPOS[cfg.tipo].palabra === "reserva" ? "hacer una reserva" : TIPOS[cfg.tipo].palabra === "pedido" ? "hacer un pedido" : "sacar un turno"}. ¿Qué días y horarios tienen?`;
    return (
      <Button asChild className="mini-link review">
        <a href={preview ? "#" : whatsappLink(wa, msg)} target="_blank" rel="noopener noreferrer" onClick={(e) => preview && e.preventDefault()}>
          <CalendarCheck />
          <span className="min-w-0 flex-1">{cfg.titulo}</span>
        </a>
      </Button>
    );
  }
  return <Agenda local={local} cfg={cfg} preview={preview} wa={wa} />;
}

function Agenda({ local, cfg, preview, wa }: { local: LocalInput; cfg: TurnosConfig; preview: boolean; wa: string }) {
  const tipo = TIPOS[cfg.tipo];
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [servicio, setServicio] = useState(cfg.servicios.length === 1 ? cfg.servicios[0]!.id : "");
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState("");
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [personas, setPersonas] = useState(2);
  const [notas, setNotas] = useState("");
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<api.TurnoCreado | null>(null);

  const ahora = ahoraAR();
  const hasta = sumarDias(ahora.fecha, cfg.max_dias);
  const ocupados = useQuery({
    queryKey: ["turnos-ocupados", local.slug, ahora.fecha],
    queryFn: () => api.getTurnosOcupados(local.slug, ahora.fecha, hasta),
    enabled: open && !preview,
    staleTime: 15_000,
  });
  const lista = ocupados.data ?? [];
  const necesitaServicio = cfg.servicios.length > 0;
  const dur = duracionDe(cfg, servicio);
  const fechas = useMemo(() => fechasDisponibles(cfg, dur, lista), [cfg, dur, lista]);
  const horas = useMemo(() => (fecha && cfg.modo_hora === "hora" ? horariosLibres(cfg, fecha, dur, lista) : []), [cfg, fecha, dur, lista]);
  const elegida = cfg.servicios.find((s) => s.id === servicio);

  const reset = () => { setDone(null); setFecha(""); setHora(""); setNotas(""); setError(""); setExtra({}); };
  const pickServicio = (id: string) => { setServicio(id); setFecha(""); setHora(""); };

  async function enviar() {
    setError("");
    if (necesitaServicio && !servicio) return setError("Elegí un servicio.");
    if (!fecha) return setError("Elegí un día.");
    if (cfg.modo_hora === "hora" && !hora) return setError("Elegí un horario.");
    if (nombre.trim().length < 2) return setError("Escribí tu nombre.");
    const num = normalizeWhatsapp(telefono);
    if (!num.ok) return setError(num.nota || "Revisá tu WhatsApp: incluí el código de área.");
    for (const c of cfg.campos) if (c.requerido && !(extra[c.id] || "").trim()) return setError(`Completá: ${c.label}`);
    if (preview) return setError("Esto es una vista previa: acá se enviaría el pedido.");
    setSending(true);
    try {
      const respuestas: Record<string, string> = {};
      for (const c of cfg.campos) if ((extra[c.id] || "").trim()) respuestas[c.label] = extra[c.id]!.trim();
      const r = await api.crearTurno(local.slug, {
        servicio_id: servicio || null, fecha, hora: cfg.modo_hora === "hora" ? hora : null, nombre: nombre.trim(),
        whatsapp: num.digits, personas: cfg.pedir_personas ? personas : null, notas: notas.trim(), extra: respuestas,
      });
      setDone(r);
      void qc.invalidateQueries({ queryKey: ["turnos-ocupados", local.slug] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos guardar tu pedido.");
      void qc.invalidateQueries({ queryKey: ["turnos-ocupados", local.slug] });
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <Button type="button" className="mini-link review" onClick={() => setOpen(!open)} aria-expanded={open}>
        <CalendarCheck />
        <span className="flex-1">{cfg.titulo}</span>
        <ChevronDown className={open ? "rotate-180" : ""} />
      </Button>
      {open && (
        <div className="mini-panel turno-box mt-3">
          {done ? (
            <div className="text-center">
              <CheckCircle2 className="mx-auto size-9" style={{ color: "var(--user-accent, var(--mini-accent))" }} />
              <h2 className="mt-3 text-base font-semibold">{done.estado === "confirmado" ? "¡Listo, está confirmado!" : `¡Recibimos tu ${tipo.palabra}!`}</h2>
              <p className="mt-2 text-sm opacity-80">
                {fechaLarga(done.fecha)}{done.hora ? ` · ${horaCorta(done.hora)} hs` : ""}
                {done.servicio ? <><br />{done.servicio}</> : null}
              </p>
              <p className="mt-3 text-xs opacity-70">
                {cfg.mensaje_confirmacion.trim() || (done.estado === "confirmado" ? "Te esperamos." : "El local lo va a revisar y te confirma por WhatsApp.")}
              </p>
              {wa && (
                <Button asChild className="mini-link mt-5">
                  <a href={whatsappLink(wa, mensajeTurno({ local: local.nombre, c: cfg, nombre, fecha: done.fecha, hora: done.hora, servicio: done.servicio, personas: cfg.pedir_personas ? personas : null }))} target="_blank" rel="noopener noreferrer">
                    <MessageCircle />
                    <span>Avisar por WhatsApp</span>
                  </a>
                </Button>
              )}
              <button type="button" className="turno-link mt-4" onClick={reset}>Hacer otro</button>
            </div>
          ) : (
            <div className="space-y-5">
              {cfg.descripcion && <p className="text-xs opacity-75">{cfg.descripcion}</p>}

              {necesitaServicio && (
                <div>
                  <p className="turno-label">1. {tipo.id === "restaurante" ? "¿Dónde preferís?" : tipo.id === "reposteria" ? "¿Qué querés pedir?" : "Elegí el servicio"}</p>
                  <div className="turno-grid">
                    {cfg.servicios.map((s) => (
                      <button key={s.id} type="button" className={`turno-chip ${servicio === s.id ? "on" : ""}`} onClick={() => pickServicio(s.id)}>
                        <span>{s.nombre}</span>
                        {(s.precio || (cfg.modo_hora === "hora" && s.duracion_min > 0)) && (
                          <small>{[cfg.modo_hora === "hora" && s.duracion_min > 0 ? `${s.duracion_min} min` : "", s.precio].filter(Boolean).join(" · ")}</small>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(!necesitaServicio || servicio) && (
                <div>
                  <p className="turno-label">{necesitaServicio ? "2" : "1"}. {cfg.modo_hora === "dia" ? "Elegí el día de entrega" : "Elegí el día"}</p>
                  {ocupados.isPending && !preview ? (
                    <p className="flex items-center gap-2 text-xs opacity-70"><Loader2 className="size-3.5 animate-spin" />Buscando lugar…</p>
                  ) : fechas.length === 0 ? (
                    <p className="text-xs opacity-75">Por ahora no hay lugar disponible. Escribinos por WhatsApp y vemos cómo ayudarte.</p>
                  ) : (
                    <div className="turno-days" role="listbox" aria-label="Días disponibles">
                      {fechas.map((f) => (
                        <button key={f} type="button" role="option" aria-selected={fecha === f} className={`turno-day ${fecha === f ? "on" : ""}`} onClick={() => { setFecha(f); setHora(""); }}>
                          <small>{NOMBRE_DIA[diaSemana(f)]!.slice(0, 3)}</small>
                          <strong>{Number(f.slice(8))}</strong>
                          <small>{NOMBRE_MES[Number(f.slice(5, 7)) - 1]!.slice(0, 3)}</small>
                        </button>
                      ))}
                    </div>
                  )}
                  {fecha && <p className="mt-2 text-xs opacity-80">{fechaLarga(fecha)}{cfg.modo_hora === "dia" ? ` · Retiro o entrega: ${franjaTexto(cfg, fecha)}` : ""}</p>}
                </div>
              )}

              {fecha && cfg.modo_hora === "hora" && (
                <div>
                  <p className="turno-label">{necesitaServicio ? "3" : "2"}. Elegí el horario</p>
                  <div className="turno-hours">
                    {horas.map((h) => (
                      <button key={h} type="button" className={`turno-chip small ${hora === h ? "on" : ""}`} onClick={() => setHora(h)}>{h}</button>
                    ))}
                  </div>
                  {elegida && elegida.duracion_min > 0 && <p className="mt-2 text-[11px] opacity-65">Dura aproximadamente {elegida.duracion_min} minutos.</p>}
                </div>
              )}

              {fecha && (cfg.modo_hora === "dia" || hora) && (
                <div className="space-y-3">
                  <p className="turno-label">Tus datos</p>
                  <input className="turno-input" placeholder="Tu nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" maxLength={80} />
                  <input className="turno-input" placeholder="Tu WhatsApp (ej: 3544 123456)" inputMode="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} autoComplete="tel" maxLength={30} />
                  {cfg.pedir_personas && (
                    <label className="turno-row">
                      <span>¿Cuántas personas?</span>
                      <select className="turno-input w-24" value={personas} onChange={(e) => setPersonas(Number(e.target.value))}>
                        {Array.from({ length: cfg.max_personas }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </label>
                  )}
                  {cfg.campos.map((c) => (
                    <div key={c.id}>
                      <label className="mb-1 block text-xs opacity-80">{c.label}{c.requerido ? " *" : ""}</label>
                      {c.tipo === "textarea" ? (
                        <textarea className="turno-input" rows={3} maxLength={400} value={extra[c.id] || ""} onChange={(e) => setExtra({ ...extra, [c.id]: e.target.value })} />
                      ) : c.tipo === "select" ? (
                        <select className="turno-input" value={extra[c.id] || ""} onChange={(e) => setExtra({ ...extra, [c.id]: e.target.value })}>
                          <option value="">Elegí una opción</option>
                          {c.opciones.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                      ) : (
                        <input className="turno-input" type={c.tipo === "number" ? "number" : "text"} inputMode={c.tipo === "number" ? "numeric" : undefined} maxLength={200} value={extra[c.id] || ""} onChange={(e) => setExtra({ ...extra, [c.id]: e.target.value })} />
                      )}
                    </div>
                  ))}
                  <textarea className="turno-input" rows={2} maxLength={500} placeholder="Comentarios (opcional)" value={notas} onChange={(e) => setNotas(e.target.value)} />
                  {error && <p role="alert" className="turno-error">{error}</p>}
                  <Button type="button" className="mini-link review w-full" disabled={sending} onClick={() => void enviar()}>
                    {sending ? <Loader2 className="animate-spin" /> : <CalendarCheck />}
                    <span className="flex-1">{sending ? "Enviando…" : `Confirmar ${tipo.palabra}`}</span>
                  </Button>
                  <p className="text-center text-[10px] opacity-60">Usamos tu WhatsApp solo para confirmarte el {tipo.palabra}.</p>
                </div>
              )}
              {error && !(fecha && (cfg.modo_hora === "dia" || hora)) && <p role="alert" className="turno-error">{error}</p>}
            </div>
          )}
        </div>
      )}
    </>
  );
}
