import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Database, MessageCircle, NotebookPen } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";
import { Field } from "./studio/fields";
import * as api from "@/lib/api";
import { ahoraAR } from "@/lib/turnos";
import { normalizeWhatsapp } from "@/lib/whatsapp";
import type { Local } from "@/lib/types";

const DIA = 86_400_000;
const dias = (a: string, b: string) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / DIA);
const pesos = (n: number | null) => (n == null ? "–" : new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n));
const fechaAR = (ymd: string) => ymd.split("-").reverse().join("/");
export function masUnMes(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  const ultimo = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, ultimo))).toISOString().slice(0, 10);
}

type Semaforo = { nivel: 0 | 1 | 2 | 3; texto: string };
function semaforo(hasta: string | null | undefined, hoy: string): Semaforo {
  if (!hasta) return { nivel: 0, texto: "Sin fecha de pago" };
  const d = dias(hasta, hoy);
  if (d < 0) return { nivel: 3, texto: `Vencido hace ${-d} día${d === -1 ? "" : "s"}` };
  if (d <= 7) return { nivel: 2, texto: d === 0 ? "Vence hoy" : `Vence en ${d} día${d === 1 ? "" : "s"}` };
  return { nivel: 1, texto: `Al día hasta el ${fechaAR(hasta)}` };
}
const PUNTO = ["bg-muted-foreground", "bg-success", "bg-yellow-500", "bg-destructive"];

function problemas(l: Local, hoy: string): string[] {
  const out: string[] = [];
  const wa = normalizeWhatsapp(l.whatsapp);
  if (!l.whatsapp.trim()) out.push("Sin WhatsApp");
  else if (!wa.ok) out.push("WhatsApp con formato dudoso");
  if (!l.horarios.trim()) out.push("Sin horarios");
  if (!l.maps_url.trim()) out.push("Sin ubicación");
  if (!l.review_url.trim() && !l.place_id.trim()) out.push("Sin enlace de reseñas");
  if (l.escaneos_total === 0 && dias(hoy, l.created_at.slice(0, 10)) > 7) out.push("Nadie entró desde que se creó");
  return out;
}

/** Panel de control del negocio: qué atender hoy, cobros (pago único), salud de cada local y respaldo. */
export function Cartera({ locales }: { locales: Local[] }) {
  const client = useQueryClient();
  const hoy = ahoraAR().fecha;
  const [ficha, setFicha] = useState<Local | null>(null);
  const [respaldando, setRespaldando] = useState(false);
  const accesos = useQuery({ queryKey: ["accesos-pendientes"], queryFn: api.listAccesos, retry: false });
  const admin = useQuery({ queryKey: ["local-admin"], queryFn: api.listLocalAdmin, retry: false });
  const todosPagos = useQuery({ queryKey: ["pagos-todos"], queryFn: api.listTodosPagos, retry: false });
  const datos = useMemo(() => new Map((admin.data ?? []).map((a) => [a.local_id, a])), [admin.data]);
  const pagado = useMemo(() => {
    const m = new Map<string, { total: number; ultimo: string }>();
    for (const p of todosPagos.data ?? []) {
      const x = m.get(p.local_id) ?? { total: 0, ultimo: "" };
      m.set(p.local_id, { total: x.total + (p.monto ?? 0), ultimo: p.fecha > x.ultimo ? p.fecha : x.ultimo });
    }
    return m;
  }, [todosPagos.data]);

  const activos = locales.filter((l) => l.activo);
  const saldo = (l: Local) => Math.max((datos.get(l.id)?.monto_mensual ?? 0) - (pagado.get(l.id)?.total ?? 0), 0);
  const conSuscripcion = activos.some((l) => datos.get(l.id)?.pagado_hasta);
  const filas = activos
    .map((l) => ({ l, s: semaforo(datos.get(l.id)?.pagado_hasta, hoy) }))
    .sort((a, b) => (conSuscripcion ? b.s.nivel - a.s.nivel : saldo(b.l) - saldo(a.l)));
  const vencidos = filas.filter((f) => f.s.nivel === 3).length;
  const pendientes = (accesos.data ?? []).filter((a) => a.estado === "pendiente").length;
  const alertas = activos.map((l) => ({ l, p: problemas(l, hoy) })).filter((x) => x.p.length > 0);
  const ranking = [...activos].sort((a, b) => b.escaneos_total - a.escaneos_total);
  const cobrado = [...pagado.values()].reduce((s, x) => s + x.total, 0);
  const porCobrar = activos.reduce((s, l) => s + saldo(l), 0);

  const recordar = (l: Local) => {
    const wa = normalizeWhatsapp(l.whatsapp);
    const hasta = datos.get(l.id)?.pagado_hasta;
    const texto = conSuscripcion && hasta
      ? `Hola! Te escribo por el servicio de la tarjeta digital de ${l.nombre} (vence el ${fechaAR(hasta)}). ¿Coordinamos el pago?`
      : `Hola! Te escribo por la tarjeta digital de ${l.nombre}: queda un saldo de ${pesos(saldo(l))}. ¿Coordinamos?`;
    window.open(`https://wa.me/${wa.digits}?text=${encodeURIComponent(texto)}`, "_blank", "noopener,noreferrer");
  };
  const respaldar = async () => {
    setRespaldando(true);
    try {
      const copia = await api.exportarCopia();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(copia, null, 2)], { type: "application/json" }));
      a.download = `copia-dbx-${hoy}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast.success("Copia descargada. Guardala en un lugar seguro.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos generar la copia.");
    } finally {
      setRespaldando(false);
    }
  };
  const actualizar = () => {
    void client.invalidateQueries({ queryKey: ["local-admin"] });
    void client.invalidateQueries({ queryKey: ["pagos-todos"] });
  };

  return (
    <>
      <section className="chart-section mt-5" aria-label="Para atender hoy">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium">Para atender hoy</h2>
          <Button type="button" variant="outline" size="sm" disabled={respaldando} onClick={() => void respaldar()}><Database />Copia de seguridad</Button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 text-center sm:grid-cols-4">
          <Link to="/admin/clientes" className="rounded-md border p-3"><strong className="font-display text-2xl">{pendientes}</strong><p className="text-[10px] text-muted-foreground">Solicitudes de acceso</p></Link>
          <div className="rounded-md border p-3"><strong className="font-display text-xl">{pesos(cobrado)}</strong><p className="text-[10px] text-muted-foreground">Total cobrado</p></div>
          <div className="rounded-md border p-3"><strong className="font-display text-xl">{pesos(porCobrar)}</strong><p className="text-[10px] text-muted-foreground">Por cobrar</p></div>
          <div className="rounded-md border p-3"><strong className="font-display text-2xl">{alertas.length}</strong><p className="text-[10px] text-muted-foreground">Locales con alertas</p></div>
        </div>
        {conSuscripcion && vencidos > 0 && <p className="mt-3 text-[11px] text-destructive">{vencidos} local{vencidos > 1 ? "es" : ""} con la suscripción vencida.</p>}
      </section>

      <section className="chart-section mt-5" aria-label="Cobros">
        <h2 className="text-sm font-medium">Clientes y cobros</h2>
        <p className="mt-1 text-[11px] text-muted-foreground">Cargá en la ficha el precio acordado y registrá cada pago. Si queda saldo, aparece el recordatorio.</p>
        <ul className="mt-4 divide-y rounded-md border">
          {filas.map(({ l, s }) => {
            const info = datos.get(l.id);
            const p = pagado.get(l.id);
            const debe = saldo(l);
            const nivel = info?.pagado_hasta ? s.nivel : debe > 0 ? 2 : p ? 1 : 0;
            const texto = info?.pagado_hasta ? s.texto : info?.monto_mensual == null ? (p ? `Pagó ${pesos(p.total)}` : "Sin precio cargado") : debe > 0 ? `Debe ${pesos(debe)} de ${pesos(info.monto_mensual)}` : `Pagado · ${pesos(p?.total ?? 0)}`;
            return (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-xs">
                <span className="flex min-w-0 items-center gap-2"><span className={`size-2 shrink-0 rounded-full ${PUNTO[nivel]}`} /><span className="min-w-0 truncate"><strong>{l.nombre}</strong> · {texto}</span></span>
                <span className="flex gap-2">
                  {(debe > 0 || (info?.pagado_hasta && s.nivel >= 2)) && <Button type="button" size="sm" variant="outline" onClick={() => recordar(l)}><MessageCircle />Recordar</Button>}
                  <Button type="button" size="sm" variant="ghost" onClick={() => setFicha(l)}><NotebookPen />Ficha</Button>
                </span>
              </li>
            );
          })}
          {filas.length === 0 && <li className="p-3 text-xs text-muted-foreground">No hay locales activos.</li>}
        </ul>
      </section>

      {alertas.length > 0 && (
        <section className="chart-section mt-5" aria-label="Alertas de salud">
          <h2 className="flex items-center gap-2 text-sm font-medium"><AlertTriangle className="size-4" />Alertas de salud</h2>
          <p className="mt-1 text-[11px] text-muted-foreground">Cosas que conviene completar antes de que el cliente lo note.</p>
          <ul className="mt-4 divide-y rounded-md border">
            {alertas.slice(0, 8).map(({ l, p }) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-xs">
                <span className="min-w-0"><strong>{l.nombre}</strong> · <span className="text-muted-foreground">{p.join(" · ")}</span></span>
                <Button asChild size="sm" variant="outline"><Link to="/admin/editar/$id" params={{ id: l.id }}>Revisar</Link></Button>
              </li>
            ))}
          </ul>
          {alertas.length > 8 && <p className="mt-2 text-[10px] text-muted-foreground">Y {alertas.length - 8} locales más.</p>}
        </section>
      )}

      {ranking.length >= 4 && (
        <section className="chart-section mt-5" aria-label="Ranking de visitas">
          <h2 className="text-sm font-medium">Quién recibe más y menos visitas</h2>
          <div className="mt-4 grid gap-4 text-xs sm:grid-cols-2">
            <div><p className="mb-2 text-[10px] text-muted-foreground">Más visitas</p>{ranking.slice(0, 3).map((l) => <p key={l.id} className="flex justify-between py-1"><span className="truncate">{l.nombre}</span><strong>{l.escaneos_total.toLocaleString("es-AR")}</strong></p>)}</div>
            <div><p className="mb-2 text-[10px] text-muted-foreground">Menos visitas (ayudalos con una promo)</p>{ranking.slice(-3).reverse().map((l) => <p key={l.id} className="flex justify-between py-1"><span className="truncate">{l.nombre}</span><strong>{l.escaneos_total.toLocaleString("es-AR")}</strong></p>)}</div>
          </div>
        </section>
      )}

      {ficha && <Ficha local={ficha} onClose={() => setFicha(null)} onSaved={actualizar} actual={datos.get(ficha.id)} hoy={hoy} />}
    </>
  );
}

function Ficha({ local, actual, hoy, onClose, onSaved }: { local: Local; actual: api.LocalAdmin | undefined; hoy: string; onClose: () => void; onSaved: () => void }) {
  const [precio, setPrecio] = useState(actual?.monto_mensual == null ? "" : String(actual.monto_mensual));
  const [notas, setNotas] = useState(actual?.notas ?? "");
  const [pagoMonto, setPagoMonto] = useState("");
  const [pagoNota, setPagoNota] = useState("");
  const [busy, setBusy] = useState(false);
  const pagos = useQuery({ queryKey: ["pagos", local.id], queryFn: () => api.listPagos(local.id) });
  const num = (t: string) => { const n = Number(t.replace(",", ".")); return t.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : null; };
  const row = (): api.LocalAdmin => ({ local_id: local.id, pagado_hasta: actual?.pagado_hasta ?? null, monto_mensual: num(precio), notas });

  const guardar = async () => {
    setBusy(true);
    try { await api.saveLocalAdmin(row()); onSaved(); toast.success("Ficha guardada"); onClose(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "No pudimos guardar la ficha."); }
    finally { setBusy(false); }
  };
  const registrarPago = async () => {
    const monto = num(pagoMonto);
    if (monto === null || monto <= 0) { toast.error("Ingresá el monto del pago."); return; }
    setBusy(true);
    try {
      await api.addPago(local.id, monto, pagoNota.trim() || "Pago");
      await api.saveLocalAdmin(row());
      setPagoMonto(""); setPagoNota("");
      onSaved();
      await pagos.refetch();
      toast.success("Pago registrado");
    } catch (e) { toast.error(e instanceof Error ? e.message : "No pudimos registrar el pago."); }
    finally { setBusy(false); }
  };
  const total = (pagos.data ?? []).reduce((s, p) => s + (p.monto ?? 0), 0);

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ficha de {local.nombre}</DialogTitle>
          <DialogDescription>Solo la ves vos: el cliente no tiene acceso a estos datos.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field label="Precio acordado (ARS)" hint="Lo que le cobrás por armar su tarjeta."><input inputMode="decimal" className="field-input" value={precio} onChange={(e) => setPrecio(e.target.value)} placeholder="50000" /></Field>
          <Field label="Notas" hint="Qué contrató, qué te pidió, cuándo hablaron."><textarea className="field-input" rows={3} value={notas} onChange={(e) => setNotas(e.target.value)} /></Field>
        </div>
        <div>
          <p className="mb-2 text-xs font-medium">Pagos recibidos · {pesos(total)}</p>
          {pagos.data && pagos.data.length > 0 ? (
            <ul className="max-h-32 divide-y overflow-auto rounded-md border text-xs">{pagos.data.map((p) => <li key={p.id} className="flex justify-between p-2"><span>{fechaAR(p.fecha)} · {p.nota}</span><strong>{pesos(p.monto)}</strong></li>)}</ul>
          ) : <p className="text-[11px] text-muted-foreground">Todavía no registraste pagos.</p>}
          <div className="mt-3 grid grid-cols-[1fr_1fr_auto] items-end gap-2">
            <Field label="Monto"><input inputMode="decimal" className="field-input" value={pagoMonto} onChange={(e) => setPagoMonto(e.target.value)} placeholder="25000" /></Field>
            <Field label="Detalle"><input className="field-input" value={pagoNota} onChange={(e) => setPagoNota(e.target.value)} placeholder="Seña, saldo…" /></Field>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void registrarPago()}>Registrar</Button>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cerrar</Button>
          <Button type="button" disabled={busy} onClick={() => void guardar()}>Guardar ficha</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
