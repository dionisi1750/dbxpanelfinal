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
function masUnMes(ymd: string) {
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
  if (!l.review_url.trim()) out.push("Sin enlace de reseñas");
  if (l.escaneos_total === 0 && dias(hoy, l.created_at.slice(0, 10)) > 7) out.push("Nadie entró desde que se creó");
  return out;
}

/** Panel de control del negocio: qué atender hoy, cobros, salud de cada local y respaldo. */
export function Cartera({ locales }: { locales: Local[] }) {
  const client = useQueryClient();
  const hoy = ahoraAR().fecha;
  const [ficha, setFicha] = useState<Local | null>(null);
  const [respaldando, setRespaldando] = useState(false);
  const accesos = useQuery({ queryKey: ["accesos-pendientes"], queryFn: api.listAccesos, retry: false });
  const admin = useQuery({ queryKey: ["local-admin"], queryFn: api.listLocalAdmin, retry: false });
  const datos = useMemo(() => new Map((admin.data ?? []).map((a) => [a.local_id, a])), [admin.data]);

  const activos = locales.filter((l) => l.activo);
  const filas = activos
    .map((l) => ({ l, s: semaforo(datos.get(l.id)?.pagado_hasta, hoy) }))
    .sort((a, b) => b.s.nivel - a.s.nivel);
  const vencidos = filas.filter((f) => f.s.nivel === 3).length;
  const porVencer = filas.filter((f) => f.s.nivel === 2).length;
  const pendientes = (accesos.data ?? []).filter((a) => a.estado === "pendiente").length;
  const alertas = activos.map((l) => ({ l, p: problemas(l, hoy) })).filter((x) => x.p.length > 0);
  const ranking = [...activos].sort((a, b) => b.escaneos_total - a.escaneos_total);
  const mensual = filas.reduce((s, f) => s + (datos.get(f.l.id)?.monto_mensual ?? 0), 0);

  const recordar = (l: Local, hasta?: string | null) => {
    const wa = normalizeWhatsapp(l.whatsapp);
    const texto = `Hola! Te escribo por el servicio de la tarjeta digital de ${l.nombre}${hasta ? ` (vence el ${fechaAR(hasta)})` : ""}. ¿Coordinamos el pago?`;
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

  return (
    <>
      <section className="chart-section mt-5" aria-label="Para atender hoy">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium">Para atender hoy</h2>
          <Button type="button" variant="outline" size="sm" disabled={respaldando} onClick={() => void respaldar()}><Database />Copia de seguridad</Button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 text-center sm:grid-cols-4">
          <Link to="/admin/clientes" className="rounded-md border p-3"><strong className="font-display text-2xl">{pendientes}</strong><p className="text-[10px] text-muted-foreground">Solicitudes de acceso</p></Link>
          <div className="rounded-md border p-3"><strong className="font-display text-2xl text-destructive">{vencidos}</strong><p className="text-[10px] text-muted-foreground">Cobros vencidos</p></div>
          <div className="rounded-md border p-3"><strong className="font-display text-2xl">{porVencer}</strong><p className="text-[10px] text-muted-foreground">Vencen esta semana</p></div>
          <div className="rounded-md border p-3"><strong className="font-display text-2xl">{alertas.length}</strong><p className="text-[10px] text-muted-foreground">Locales con alertas</p></div>
        </div>
        {mensual > 0 && <p className="mt-3 text-[11px] text-muted-foreground">Facturación mensual cargada: <strong>{pesos(mensual)}</strong></p>}
      </section>

      <section className="chart-section mt-5" aria-label="Cobros">
        <h2 className="text-sm font-medium">Cobros por local</h2>
        <p className="mt-1 text-[11px] text-muted-foreground">Ordenado por urgencia. Cargá la fecha de «pagado hasta» en la ficha de cada local.</p>
        <ul className="mt-4 divide-y rounded-md border">
          {filas.map(({ l, s }) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-xs">
              <span className="flex min-w-0 items-center gap-2"><span className={`size-2 shrink-0 rounded-full ${PUNTO[s.nivel]}`} /><span className="min-w-0 truncate"><strong>{l.nombre}</strong> · {s.texto}{datos.get(l.id)?.monto_mensual ? ` · ${pesos(datos.get(l.id)!.monto_mensual)}` : ""}</span></span>
              <span className="flex gap-2">
                {s.nivel >= 2 && <Button type="button" size="sm" variant="outline" onClick={() => recordar(l, datos.get(l.id)?.pagado_hasta)}><MessageCircle />Recordar pago</Button>}
                <Button type="button" size="sm" variant="ghost" onClick={() => setFicha(l)}><NotebookPen />Ficha</Button>
              </span>
            </li>
          ))}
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

      {ficha && <Ficha local={ficha} onClose={() => setFicha(null)} onSaved={() => void client.invalidateQueries({ queryKey: ["local-admin"] })} actual={datos.get(ficha.id)} hoy={hoy} />}
    </>
  );
}

function Ficha({ local, actual, hoy, onClose, onSaved }: { local: Local; actual: api.LocalAdmin | undefined; hoy: string; onClose: () => void; onSaved: () => void }) {
  const [hasta, setHasta] = useState(actual?.pagado_hasta ?? "");
  const [monto, setMonto] = useState(actual?.monto_mensual == null ? "" : String(actual.monto_mensual));
  const [notas, setNotas] = useState(actual?.notas ?? "");
  const [busy, setBusy] = useState(false);
  const pagos = useQuery({ queryKey: ["pagos", local.id], queryFn: () => api.listPagos(local.id) });
  const montoNum = monto.trim() === "" ? null : Number(monto.replace(",", "."));
  const row = (h: string): api.LocalAdmin => ({ local_id: local.id, pagado_hasta: h || null, monto_mensual: montoNum !== null && Number.isFinite(montoNum) ? montoNum : null, notas });

  const guardar = async () => {
    setBusy(true);
    try { await api.saveLocalAdmin(row(hasta)); onSaved(); toast.success("Ficha guardada"); onClose(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "No pudimos guardar la ficha."); }
    finally { setBusy(false); }
  };
  const registrarPago = async () => {
    setBusy(true);
    try {
      const base = hasta && hasta >= hoy ? hasta : hoy;
      const nuevo = masUnMes(base);
      await api.addPago(local.id, row(hasta).monto_mensual, "Pago mensual");
      await api.saveLocalAdmin(row(nuevo));
      setHasta(nuevo);
      onSaved();
      await pagos.refetch();
      toast.success(`Pago registrado. Al día hasta el ${fechaAR(nuevo)}.`);
    } catch (e) { toast.error(e instanceof Error ? e.message : "No pudimos registrar el pago."); }
    finally { setBusy(false); }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ficha de {local.nombre}</DialogTitle>
          <DialogDescription>Solo la ves vos: el cliente no tiene acceso a estos datos.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pagado hasta"><input type="date" className="field-input" value={hasta} onChange={(e) => setHasta(e.target.value)} /></Field>
          <Field label="Monto mensual (ARS)"><input inputMode="decimal" className="field-input" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="15000" /></Field>
          <div className="sm:col-span-2"><Field label="Notas" hint="Qué contrata, qué te pidió, cuándo hablaron."><textarea className="field-input" rows={4} value={notas} onChange={(e) => setNotas(e.target.value)} /></Field></div>
        </div>
        <div>
          <p className="mb-2 text-xs font-medium">Historial de pagos</p>
          {pagos.data && pagos.data.length > 0 ? (
            <ul className="max-h-36 divide-y overflow-auto rounded-md border text-xs">{pagos.data.map((p) => <li key={p.id} className="flex justify-between p-2"><span>{fechaAR(p.fecha)} · {p.nota}</span><strong>{pesos(p.monto)}</strong></li>)}</ul>
          ) : <p className="text-[11px] text-muted-foreground">Todavía no registraste pagos.</p>}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={() => void registrarPago()}>Registrar pago (+1 mes)</Button>
          <Button type="button" disabled={busy} onClick={() => void guardar()}>Guardar ficha</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
