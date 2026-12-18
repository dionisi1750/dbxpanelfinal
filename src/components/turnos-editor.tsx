import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Check, HelpCircle, Inbox, Loader2, MessageCircle, Plus, Settings2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Field, Toggle } from "./studio/fields";
import * as api from "@/lib/api";
import { SOPORTE_WHATSAPP, whatsappLink } from "@/lib/whatsapp";
import {
  NOMBRE_DIA, TIPOS, TIPO_ORDEN, ahoraAR, crearId, defaultTurnosConfig, fechaLarga, horaCorta, mergeTurnosConfig, problemasConfig, sumarDias,
  type CampoExtra, type Franja, type Servicio, type Turno, type TurnoEstado, type TurnosConfig, type TipoAgenda,
} from "@/lib/turnos";

const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];

/* ---------------------------------------------------------------- Configuración */
export function TurnosEditor({ value: c, onChange, whatsappLocal = "" }: { value: TurnosConfig; onChange: (c: TurnosConfig) => void; whatsappLocal?: string }) {
  const tipo = TIPOS[c.tipo];
  const set = (patch: Partial<TurnosConfig>) => onChange({ ...c, ...patch });
  const problemas = problemasConfig(c);

  const cambiarTipo = (id: TipoAgenda) => {
    if (id === c.tipo) return;
    if (!window.confirm(`Cambiar a “${TIPOS[id].nombre}” reemplaza tus horarios, servicios y preguntas por los recomendados para ese rubro. ¿Seguir?`)) return;
    const d = defaultTurnosConfig(id, c.modo);
    onChange({ ...d, whatsapp: c.whatsapp, descripcion: c.descripcion, bloqueos: c.bloqueos, mensaje_confirmacion: c.mensaje_confirmacion });
  };
  const setDia = (d: number, franjas: Franja[]) => set({ semana: { ...c.semana, [String(d)]: franjas } });

  return (
    <div className="space-y-6">
      <section className="form-section">
        <h2>¿Cómo querés recibir turnos?</h2>
        <p className="section-caption">Es opcional. Podés cambiarlo cuando quieras.</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {([
            ["agenda", "Agenda con horarios", "El cliente elige día y hora y queda registrado en tu panel. Recomendado."],
            ["whatsapp", "Solo botón de WhatsApp", "El cliente te escribe y coordinan por chat."],
            ["off", "Sin turnos", "No se muestra nada en la mini página."],
          ] as const).map(([id, t, d]) => (
            <button key={id} type="button" onClick={() => set({ modo: id })} className={`turno-opt ${c.modo === id ? "on" : ""}`} aria-pressed={c.modo === id}>
              <strong>{t}</strong><span>{d}</span>
            </button>
          ))}
        </div>
      </section>

      {c.modo !== "off" && (
        <section className="form-section">
          <h2>Tipo de agenda</h2>
          <p className="section-caption">Elegí el rubro: las preguntas y los valores recomendados cambian según lo que elijas.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {TIPO_ORDEN.map((id) => (
              <button key={id} type="button" onClick={() => cambiarTipo(id)} className={`turno-opt ${c.tipo === id ? "on" : ""}`} aria-pressed={c.tipo === id}>
                <strong>{TIPOS[id].emoji} {TIPOS[id].nombre}</strong><span>{TIPOS[id].resumen}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {c.modo !== "off" && (
        <section className="form-section">
          <h2>Botón y contacto</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Texto del botón"><Input value={c.titulo} maxLength={40} onChange={(e) => set({ titulo: e.target.value })} /></Field>
            <Field label="WhatsApp del negocio para avisos" hint={whatsappLocal ? "Si lo dejás vacío se usa el de tu mini página." : "Con código de país y área, sin 0 ni 15."}>
              <Input inputMode="tel" placeholder={whatsappLocal || "5493544123456"} value={c.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} />
            </Field>
          </div>
          <div className="mt-4">
            <Field label="Mensaje debajo del botón (opcional)" hint="Por ejemplo: “Atendemos con turno previo. Señá tu lugar con $2.000”.">
              <textarea className="field-input" rows={2} maxLength={300} value={c.descripcion} onChange={(e) => set({ descripcion: e.target.value })} />
            </Field>
          </div>
        </section>
      )}

      {c.modo === "agenda" && (
        <>
          <section className="form-section">
            <h2>Reglas de {tipo.nombre.toLowerCase()}</h2>
            <p className="section-caption">Respondé estas preguntas y la agenda arma los horarios sola.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {tipo.preguntas.filter((q) => (q.key === "max_personas" ? c.pedir_personas : true) && (c.modo_hora === "dia" ? !["intervalo_min", "duracion_min"].includes(q.key) : true)).map((q) => (
                <Field key={q.key} label={q.pregunta} hint={q.ayuda}>
                  <div className="flex items-center gap-2">
                    <Input type="number" min={q.min} max={q.max} step={q.paso || 1} value={c[q.key]} onChange={(e) => set({ [q.key]: Math.min(q.max, Math.max(q.min, Number(e.target.value) || q.min)) } as Partial<TurnosConfig>)} />
                    <span className="text-xs text-muted-foreground">{q.unidad}</span>
                  </div>
                </Field>
              ))}
            </div>
            <div className="mt-2 divide-y">
              <Toggle label="Pedir cantidad de personas" checked={c.pedir_personas} onChange={(v) => set({ pedir_personas: v })} hint="Útil para mesas, grupos o clases." />
              <Toggle label="Reservar por día, sin elegir horario" checked={c.modo_hora === "dia"} onChange={(v) => set({ modo_hora: v ? "dia" : "hora" })} hint="Para pedidos por encargo: el cliente elige solo el día de entrega o ingreso." />
              <Toggle label="Confirmar automáticamente" checked={c.confirmacion === "auto"} onChange={(v) => set({ confirmacion: v ? "auto" : "manual" })} hint="Si lo apagás, cada pedido llega como “pendiente” y vos lo confirmás." />
            </div>
          </section>

          <section className="form-section">
            <h2>Días y horarios de atención</h2>
            <p className="section-caption">{tipo.horariosAyuda}</p>
            <div className="space-y-2">
              {ORDEN_DIAS.map((d) => {
                const fr = c.semana[String(d)] || [];
                return (
                  <div key={d} className="turno-dia">
                    <label className="flex w-28 shrink-0 items-center gap-2 text-xs font-medium">
                      <input type="checkbox" className="studio-switch" checked={fr.length > 0} aria-label={`Atiende ${NOMBRE_DIA[d]}`} onChange={(e) => setDia(d, e.target.checked ? [{ desde: "09:00", hasta: "18:00" }] : [])} />
                      {NOMBRE_DIA[d]}
                    </label>
                    <div className="min-w-0 flex-1 space-y-2">
                      {fr.length === 0 && <span className="text-xs text-muted-foreground">Cerrado</span>}
                      {fr.map((f, i) => (
                        <div key={i} className="flex flex-wrap items-center gap-2">
                          <input type="time" className="field-input w-28" value={f.desde} aria-label="Desde" onChange={(e) => setDia(d, fr.map((x, j) => (j === i ? { ...x, desde: e.target.value } : x)))} />
                          <span className="text-xs">a</span>
                          <input type="time" className="field-input w-28" value={f.hasta} aria-label="Hasta" onChange={(e) => setDia(d, fr.map((x, j) => (j === i ? { ...x, hasta: e.target.value } : x)))} />
                          <Button type="button" size="icon" variant="ghost" aria-label="Quitar franja" onClick={() => setDia(d, fr.filter((_, j) => j !== i))}><X /></Button>
                        </div>
                      ))}
                      {fr.length > 0 && fr.length < 3 && (
                        <button type="button" className="text-[11px] text-muted-foreground underline" onClick={() => setDia(d, [...fr, { desde: "16:00", hasta: "20:00" }])}>+ Agregar otra franja (ej. tarde)</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="form-section">
            <h2>{tipo.serviciosTitulo}</h2>
            <p className="section-caption">{tipo.serviciosAyuda}</p>
            <div className="space-y-2">
              {c.servicios.map((s, i) => {
                const upd = (p: Partial<Servicio>) => set({ servicios: c.servicios.map((x, j) => (j === i ? { ...x, ...p } : x)) });
                return (
                  <div key={s.id} className="turno-fila">
                    <Input placeholder="Nombre" value={s.nombre} maxLength={80} onChange={(e) => upd({ nombre: e.target.value })} aria-label="Nombre del servicio" />
                    {c.modo_hora === "hora" && <Input type="number" className="w-24" min={5} max={480} step={5} value={s.duracion_min || ""} placeholder="min" aria-label="Duración en minutos" onChange={(e) => upd({ duracion_min: Number(e.target.value) || 0 })} />}
                    <Input className="w-28" placeholder="Precio" value={s.precio} maxLength={30} aria-label="Precio (opcional)" onChange={(e) => upd({ precio: e.target.value })} />
                    <Button type="button" size="icon" variant="ghost" aria-label="Quitar servicio" onClick={() => set({ servicios: c.servicios.filter((_, j) => j !== i) })}><Trash2 /></Button>
                  </div>
                );
              })}
              <Button type="button" variant="outline" size="sm" onClick={() => set({ servicios: [...c.servicios, { id: crearId(), nombre: "", duracion_min: c.duracion_min, precio: "" }] })}><Plus />Agregar</Button>
              {c.modo_hora === "hora" && c.servicios.length > 0 && <p className="text-[10px] text-muted-foreground">Si dejás la duración vacía se usa la general ({c.duracion_min} min).</p>}
            </div>
          </section>

          <section className="form-section">
            <h2>Preguntas para tu cliente</h2>
            <p className="section-caption">Además del nombre y el WhatsApp, podés pedir datos que necesites.</p>
            <div className="space-y-2">
              {c.campos.map((q, i) => {
                const upd = (p: Partial<CampoExtra>) => set({ campos: c.campos.map((x, j) => (j === i ? { ...x, ...p } : x)) });
                return (
                  <div key={q.id} className="turno-fila flex-wrap">
                    <Input className="min-w-[10rem] flex-1" placeholder="Pregunta" value={q.label} maxLength={100} aria-label="Pregunta" onChange={(e) => upd({ label: e.target.value })} />
                    <select className="field-input w-32" value={q.tipo} aria-label="Tipo de respuesta" onChange={(e) => upd({ tipo: e.target.value as CampoExtra["tipo"] })}>
                      <option value="text">Texto corto</option><option value="textarea">Texto largo</option><option value="number">Número</option><option value="select">Opciones</option>
                    </select>
                    <label className="flex items-center gap-1 text-[11px]"><input type="checkbox" checked={q.requerido} onChange={(e) => upd({ requerido: e.target.checked })} />Obligatoria</label>
                    <Button type="button" size="icon" variant="ghost" aria-label="Quitar pregunta" onClick={() => set({ campos: c.campos.filter((_, j) => j !== i) })}><Trash2 /></Button>
                    {q.tipo === "select" && <Input className="w-full" placeholder="Opciones separadas por coma (ej: Sí, No)" value={q.opciones.join(", ")} aria-label="Opciones" onChange={(e) => upd({ opciones: e.target.value.split(",").map((o) => o.trim()).filter(Boolean) })} />}
                  </div>
                );
              })}
              {c.campos.length < 10 && <Button type="button" variant="outline" size="sm" onClick={() => set({ campos: [...c.campos, { id: crearId(), label: "", tipo: "text", requerido: false, opciones: [] }] })}><Plus />Agregar pregunta</Button>}
            </div>
          </section>

          <section className="form-section">
            <h2>Días libres y feriados</h2>
            <p className="section-caption">Fechas en las que no atendés: vacaciones, feriados, eventos. Esos días no se pueden elegir.</p>
            <DiasLibres value={c.bloqueos} onChange={(bloqueos) => set({ bloqueos })} />
          </section>

          <section className="form-section">
            <h2>Mensaje de confirmación</h2>
            <p className="section-caption">Lo ve el cliente al terminar. Por ejemplo: dirección, seña, cómo cancelar.</p>
            <textarea className="field-input" rows={3} maxLength={300} value={c.mensaje_confirmacion} onChange={(e) => set({ mensaje_confirmacion: e.target.value })} placeholder="Gracias! Si necesitás cancelar, avisanos con 24 horas." />
          </section>

          {problemas.length > 0 && (
            <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs">
              <p className="font-medium">Antes de guardar, revisá:</p>
              <ul className="mt-1 list-disc pl-5">{problemas.map((p) => <li key={p}>{p}</li>)}</ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function DiasLibres({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [f, setF] = useState("");
  const hoy = ahoraAR().fecha;
  const futuras = value.filter((d) => d >= hoy).sort();
  return (
    <div>
      <div className="flex gap-2">
        <input type="date" className="field-input w-44" min={hoy} value={f} aria-label="Fecha libre" onChange={(e) => setF(e.target.value)} />
        <Button type="button" variant="outline" disabled={!f || value.includes(f)} onClick={() => { onChange([...value, f]); setF(""); }}><Plus />Agregar</Button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {futuras.length === 0 && <span className="text-xs text-muted-foreground">No cargaste días libres.</span>}
        {futuras.map((d) => (
          <span key={d} className="turno-tag">{fechaLarga(d)}<button type="button" aria-label={`Quitar ${d}`} onClick={() => onChange(value.filter((x) => x !== d))}><X /></button></span>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Turnos recibidos */
const ESTADO_TXT: Record<TurnoEstado, string> = { pendiente: "Pendiente", confirmado: "Confirmado", cancelado: "Cancelado", completado: "Completado" };

export function TurnosInbox({ localId, cfg, nombreLocal }: { localId: string; cfg: TurnosConfig; nombreLocal: string }) {
  const qc = useQueryClient();
  const [filtro, setFiltro] = useState<"proximos" | "pendientes" | "pasados">("proximos");
  const hoy = ahoraAR().fecha;
  const q = useQuery({
    queryKey: ["turnos-lista", localId],
    queryFn: () => api.listarTurnos(localId, sumarDias(hoy, -60), sumarDias(hoy, 330)),
    refetchInterval: 10_000,
  });
  const cambiar = useMutation({
    mutationFn: ({ id, estado }: { id: string; estado: TurnoEstado }) => api.cambiarEstadoTurno(id, estado),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["turnos-lista", localId] }); void qc.invalidateQueries({ queryKey: ["turnos-resumen", localId] }); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No pudimos cambiar el estado."),
  });
  const todos = q.data ?? [];
  const lista = todos.filter((t) =>
    filtro === "pendientes" ? t.estado === "pendiente" && t.fecha >= hoy
    : filtro === "pasados" ? t.fecha < hoy || t.estado === "cancelado" || t.estado === "completado"
    : t.fecha >= hoy && (t.estado === "pendiente" || t.estado === "confirmado"));
  if (filtro === "pasados") lista.reverse();
  const pend = todos.filter((t) => t.estado === "pendiente" && t.fecha >= hoy).length;

  return (
    <div>
      <div className="client-tabs mb-4" role="tablist">
        {([["proximos", "Próximos"], ["pendientes", `Por confirmar${pend ? ` (${pend})` : ""}`], ["pasados", "Historial"]] as const).map(([id, t]) => (
          <button key={id} type="button" role="tab" aria-selected={filtro === id} data-active={filtro === id} className="client-tab" onClick={() => setFiltro(id)}>{t}</button>
        ))}
      </div>
      {q.isPending ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Cargando…</p>
        : q.isError ? <p className="text-sm text-destructive">{(q.error as Error).message}</p>
        : lista.length === 0 ? <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">No hay {filtro === "pendientes" ? "pedidos por confirmar" : filtro === "pasados" ? "turnos en el historial" : "turnos próximos"}.</p>
        : (
          <ul className="space-y-3">
            {lista.map((t) => <TurnoItem key={t.id} t={t} cfg={cfg} nombreLocal={nombreLocal} busy={cambiar.isPending} onEstado={(estado) => cambiar.mutate({ id: t.id, estado })} />)}
          </ul>
        )}
    </div>
  );
}

function TurnoItem({ t, cfg, nombreLocal, busy, onEstado }: { t: Turno; cfg: TurnosConfig; nombreLocal: string; busy: boolean; onEstado: (e: TurnoEstado) => void }) {
  const palabra = TIPOS[cfg.tipo].palabra;
  const msg = t.estado === "confirmado"
    ? `Hola ${t.nombre}! Te confirmamos tu ${palabra} en ${nombreLocal} para el ${fechaLarga(t.fecha)}${t.hora ? ` a las ${horaCorta(t.hora)}` : ""}. ¡Te esperamos!`
    : t.estado === "cancelado"
      ? `Hola ${t.nombre}! Lamentablemente no podemos sostener tu ${palabra} del ${fechaLarga(t.fecha)}. ¿Querés que coordinemos otro día?`
      : `Hola ${t.nombre}! Te escribimos de ${nombreLocal} por tu ${palabra} del ${fechaLarga(t.fecha)}${t.hora ? ` a las ${horaCorta(t.hora)}` : ""}.`;
  const extras = Object.entries(t.extra || {}).filter(([, v]) => String(v).trim());
  return (
    <li className="turno-item" data-estado={t.estado}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">{fechaLarga(t.fecha)}{t.hora ? ` · ${horaCorta(t.hora)} hs` : ""}</p>
          <p className="text-xs text-muted-foreground">{t.nombre} · {t.whatsapp}</p>
        </div>
        <span className="turno-estado" data-estado={t.estado}>{ESTADO_TXT[t.estado]}</span>
      </div>
      {(t.servicio || t.personas) && <p className="mt-2 text-xs">{[t.servicio, t.personas ? `${t.personas} persona${t.personas > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ")}</p>}
      {extras.length > 0 && <dl className="mt-2 space-y-0.5 text-xs">{extras.map(([k, v]) => <div key={k}><dt className="inline text-muted-foreground">{k}: </dt><dd className="inline">{String(v)}</dd></div>)}</dl>}
      {t.notas && <p className="mt-2 text-xs italic text-muted-foreground">“{t.notas}”</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {t.estado === "pendiente" && <Button size="sm" disabled={busy} onClick={() => onEstado("confirmado")}><Check />Confirmar</Button>}
        {t.estado === "confirmado" && t.fecha <= ahoraAR().fecha && <Button size="sm" variant="outline" disabled={busy} onClick={() => onEstado("completado")}><Check />Marcar como atendido</Button>}
        {(t.estado === "pendiente" || t.estado === "confirmado") && <Button size="sm" variant="outline" disabled={busy} onClick={() => onEstado("cancelado")}><X />Cancelar</Button>}
        {t.estado === "cancelado" && <Button size="sm" variant="outline" disabled={busy} onClick={() => onEstado("pendiente")}>Reactivar</Button>}
        <Button asChild size="sm" variant="outline"><a href={whatsappLink(t.whatsapp, msg)} target="_blank" rel="noopener noreferrer"><MessageCircle />WhatsApp</a></Button>
      </div>
    </li>
  );
}

/* ---------------------------------------------------------------- Guía */
export function TurnosGuia({ tipo }: { tipo: TipoAgenda }) {
  const t = TIPOS[tipo];
  const pasos: [string, string][] = [
    ["Elegí cómo recibir turnos", "En “Configuración” activá la agenda con horarios (o solo el botón de WhatsApp) y elegí el tipo de agenda de tu rubro."],
    ["Marcá cuándo atendés", "Prendé los días que trabajás y poné tus horarios. Todo lo que no marques queda cerrado: el cliente nunca podrá elegirlo."],
    ["Cargá tus servicios", `${t.serviciosTitulo} Con eso la agenda calcula cuántos turnos entran en cada franja.`],
    ["Bloqueá los días libres", "Vacaciones, feriados o eventos: agregalos en “Días libres y feriados” y desaparecen de la agenda."],
    ["Guardá y probá", "Tocá Guardar y abrí tu mini página desde otro celular: vas a ver el botón y podés hacer un pedido de prueba."],
  ];
  return (
    <div className="space-y-6 text-sm">
      <section className="form-section">
        <h2>Cómo se arma la agenda</h2>
        <ol className="space-y-3">{pasos.map(([a, b], i) => <li key={a} className="flex gap-3"><span className="turno-num">{i + 1}</span><div><p className="font-medium">{a}</p><p className="text-xs text-muted-foreground">{b}</p></div></li>)}</ol>
      </section>
      <section className="form-section">
        <h2>Qué pasa cuando alguien pide un {t.palabra}</h2>
        <ol className="list-decimal space-y-1 pl-5 text-xs">
          <li>Tu cliente entra a tu mini página, toca “{t.botonDefault}” y elige día y horario libres.</li>
          <li>Te deja su nombre y WhatsApp. El horario queda bloqueado al instante: nadie más puede tomarlo.</li>
          <li>El pedido aparece acá, en <strong>Turnos recibidos</strong>, como “Pendiente” (o “Confirmado” si activaste la confirmación automática).</li>
          <li>Tu cliente también puede tocar “Avisar por WhatsApp” y te llega un mensaje con todos los datos.</li>
          <li>Vos tocás <strong>Confirmar</strong> y, con el botón de WhatsApp, le avisás en un toque. Si no podés, tocá <strong>Cancelar</strong> y el horario vuelve a quedar libre.</li>
        </ol>
        <p className="mt-3 text-xs text-muted-foreground">Entrá a esta pantalla todos los días: el panel se actualiza solo cada 30 segundos mientras está abierto.</p>
      </section>
      <section className="form-section">
        <h2>Consejos para {t.nombre.toLowerCase()}</h2>
        <ul className="list-disc space-y-1 pl-5 text-xs">{t.consejos.map((c) => <li key={c}>{c}</li>)}</ul>
      </section>
      <section className="form-section">
        <h2>Preguntas frecuentes</h2>
        <dl className="space-y-3 text-xs">
          {([
            ["¿Qué fechas tengo que dejar libres?", "No tenés que “dejar libre” nada: marcás los días y horarios en que SÍ atendés. Los feriados y vacaciones los bloqueás en Días libres."],
            ["¿Puedo cambiar el tipo de agenda más adelante?", "Sí. Al cambiarlo te ofrecemos los valores recomendados del nuevo rubro; los días libres y tus mensajes se conservan."],
            ["¿Qué pasa si cambio horarios y ya hay turnos?", "Los turnos ya registrados se mantienen. Los cambios valen para los pedidos nuevos."],
            ["¿Un cliente puede pedir muchos turnos?", "No: cada WhatsApp puede tener hasta 3 pendientes en el mismo local."],
            ["No entiendo algo, ¿a quién le escribo?", "Escribinos por WhatsApp y te ayudamos a dejarlo andando."],
          ] as const).map(([q, a]) => <div key={q}><dt className="font-medium">{q}</dt><dd className="mt-0.5 text-muted-foreground">{a}</dd></div>)}
        </dl>
        <Button asChild className="mt-4" size="sm"><a href={whatsappLink(SOPORTE_WHATSAPP, "Hola! Necesito ayuda con la agenda de turnos de mi mini página.")} target="_blank" rel="noopener noreferrer"><HelpCircle />Pedir ayuda por WhatsApp</a></Button>
      </section>
    </div>
  );
}

/* ---------------------------------------------------------------- Panel completo (cliente y admin) */
export function TurnosPanel({ localId, nombreLocal, whatsappLocal }: { localId: string; nombreLocal: string; whatsappLocal: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["turnos-config-edit", localId], queryFn: () => api.getTurnosConfig(localId) });
  const [cfg, setCfg] = useState<TurnosConfig | null>(null);
  const [vista, setVista] = useState<"turnos" | "config" | "guia" | null>(null);
  const resumen = useQuery({ queryKey: ["turnos-resumen", localId], queryFn: () => api.resumenTurnos(localId), refetchInterval: 10_000 });

  useEffect(() => {
    if (!q.isSuccess) return;
    const c = q.data ?? defaultTurnosConfig("peluqueria", "off");
    setCfg(c);
    setVista((v) => v ?? (c.modo === "agenda" ? "turnos" : "config"));
  }, [q.isSuccess, q.data]);

  const guardar = useMutation({
    mutationFn: () => api.saveTurnosConfig(localId, mergeTurnosConfig(cfg)),
    onSuccess: () => { toast.success("Agenda guardada"); void qc.invalidateQueries({ queryKey: ["turnos-config-edit", localId] }); void qc.invalidateQueries({ queryKey: ["turnos-config"] }); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No pudimos guardar."),
  });

  if (q.isPending || !cfg) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Cargando agenda…</p>;
  if (q.isError) return <p className="text-sm text-destructive">{(q.error as Error).message}</p>;
  const pend = resumen.data?.pendientes ?? 0;
  const bloqueado = problemasConfig(cfg).length > 0;

  return (
    <div className="space-y-5">
      <div className="client-tabs" role="tablist">
        {cfg.modo === "agenda" && <button type="button" role="tab" data-active={vista === "turnos"} aria-selected={vista === "turnos"} className="client-tab" onClick={() => setVista("turnos")}><Inbox className="mr-1.5 inline size-3.5" />Turnos recibidos{pend ? ` (${pend})` : ""}</button>}
        <button type="button" role="tab" data-active={vista === "config"} aria-selected={vista === "config"} className="client-tab" onClick={() => setVista("config")}><Settings2 className="mr-1.5 inline size-3.5" />Configuración</button>
        <button type="button" role="tab" data-active={vista === "guia"} aria-selected={vista === "guia"} className="client-tab" onClick={() => setVista("guia")}><HelpCircle className="mr-1.5 inline size-3.5" />Cómo funciona</button>
      </div>
      {cfg.modo === "agenda" && resumen.data && vista === "turnos" && (
        <div className="grid grid-cols-3 gap-2 text-center">
          {([["Por confirmar", resumen.data.pendientes], ["Hoy", resumen.data.hoy], ["Próximos", resumen.data.proximos]] as const).map(([l, n]) => <div key={l} className="rounded-md border p-3"><p className="text-xl font-semibold">{n}</p><p className="text-[10px] uppercase tracking-wide text-muted-foreground">{l}</p></div>)}
        </div>
      )}
      {vista === "turnos" && cfg.modo === "agenda" && <TurnosInbox localId={localId} cfg={cfg} nombreLocal={nombreLocal} />}
      {vista === "guia" && <TurnosGuia tipo={cfg.tipo} />}
      {vista === "config" && (
        <>
          <TurnosEditor value={cfg} onChange={setCfg} whatsappLocal={whatsappLocal} />
          <div className="sticky bottom-3 flex justify-end">
            <Button type="button" disabled={guardar.isPending || bloqueado} onClick={() => guardar.mutate()}>{guardar.isPending ? <Loader2 className="animate-spin" /> : <CalendarCheck />}Guardar agenda</Button>
          </div>
        </>
      )}
    </div>
  );
}
