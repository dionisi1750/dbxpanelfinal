import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, Pause, Trash2, UserCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Busy, ErrorState, Loading } from "@/components/common";
import { Field } from "@/components/studio/fields";
import { getSession, listAccesos, quitarAcceso, resolverAcceso } from "@/lib/api";
import { pageHead } from "@/lib/meta";
import type { AccesoCliente, AccesoEstado } from "@/lib/types";

export const Route = createFileRoute("/admin/clientes")({
  head: () => pageHead("Clientes", "Aprobá los accesos al panel de edición de tus clientes."),
  component: Clientes,
});

const etiqueta: Record<AccesoEstado, string> = { pendiente: "Pendiente", aprobado: "Aprobado", rechazado: "Rechazado", suspendido: "Pausado" };
const fecha = (iso: string) =>
  iso ? new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" }) : "";

function Clientes() {
  const client = useQueryClient();
  const session = useQuery({ queryKey: ["session"], queryFn: getSession });
  const query = useQuery({ queryKey: ["accesos"], queryFn: listAccesos, enabled: session.data?.role === "admin" });
  const [action, setAction] = useState<{ acceso: AccesoCliente; estado: AccesoEstado } | null>(null);
  const [remove, setRemove] = useState<AccesoCliente | null>(null);
  const [nota, setNota] = useState("");
  const [busy, setBusy] = useState(false);
  if (session.isPending) return <Loading />;
  if (session.data?.role !== "admin") return <ErrorState message="Solo un administrador puede ver esta sección." />;
  const refresh = () => client.invalidateQueries({ queryKey: ["accesos"] });
  const apply = async () => {
    if (!action) return;
    setBusy(true);
    try {
      await resolverAcceso(action.acceso.id, action.estado, nota);
      await refresh();
      toast.success(`Acceso ${etiqueta[action.estado].toLowerCase()}`);
      setAction(null);
      setNota("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos actualizar el acceso.");
    } finally {
      setBusy(false);
    }
  };
  const erase = async () => {
    if (!remove) return;
    setBusy(true);
    try {
      await quitarAcceso(remove.id);
      await refresh();
      toast.success("Acceso eliminado");
      setRemove(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos eliminar el acceso.");
    } finally {
      setBusy(false);
    }
  };
  const pendientes = query.data?.filter((a) => a.estado === "pendiente").length ?? 0;
  return (
    <>
      <p className="eyebrow mb-3">Panel de edición para clientes</p>
      <h1 className="text-[30px] font-semibold leading-tight">
        Clientes
        {pendientes > 0 && <span className="ml-3 align-middle rounded bg-primary px-2 py-0.5 text-xs font-normal text-primary-foreground">{pendientes} pendiente{pendientes > 1 ? "s" : ""}</span>}
      </h1>
      <p className="mt-2 max-w-xl text-[13px] text-muted-foreground">
        Cuando un cliente crea su acceso en <code>/su-local/edit</code>, aparece acá. Aprobalo recién cuando se confirme el pago.
      </p>
      <div className="mt-8">
        {query.isPending ? (
          <Loading />
        ) : query.isError ? (
          <ErrorState message={query.error.message} retry={() => void query.refetch()} />
        ) : query.data.length === 0 ? (
          <div className="rounded-lg border border-dashed py-14 text-center">
            <UserCheck className="mx-auto mb-4 size-8 text-muted-foreground" />
            <p className="text-sm font-medium">Todavía no hay solicitudes</p>
            <p className="mt-1 text-xs text-muted-foreground">Van a aparecer cuando un cliente abra su enlace /edit.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {query.data.map((a) => (
              <li key={a.id} className="rounded-lg border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {a.local_nombre}
                      <span className="rounded border bg-surface px-2 py-0.5 text-[9px] font-normal">{etiqueta[a.estado]}</span>
                      {a.rol === "colaborador" && <span className="rounded border px-2 py-0.5 text-[9px] font-normal text-muted-foreground">Colaborador</span>}
                    </p>
                    <p className="mt-1 break-all text-xs text-muted-foreground">{a.email}</p>
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      Solicitado {fecha(a.created_at)}
                      {a.resuelto_at ? ` · Resuelto ${fecha(a.resuelto_at)}` : ""}
                    </p>
                    {a.nota && <p className="mt-2 text-xs">📝 {a.nota}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button asChild variant="ghost" size="sm">
                      <a href={`/${a.local_slug}/edit`} target="_blank" rel="noopener noreferrer"><ExternalLink />Ver</a>
                    </Button>
                    {a.estado !== "aprobado" && a.rol === "principal" && (
                      <Button size="sm" onClick={() => setAction({ acceso: a, estado: "aprobado" })}><Check />Aprobar</Button>
                    )}
                    {a.estado === "aprobado" && a.rol === "principal" && (
                      <Button size="sm" variant="outline" onClick={() => setAction({ acceso: a, estado: "suspendido" })}><Pause />Pausar</Button>
                    )}
                    {a.estado === "pendiente" && (
                      <Button size="sm" variant="outline" onClick={() => setAction({ acceso: a, estado: "rechazado" })}><X />Rechazar</Button>
                    )}
                    <Button size="icon" variant="ghost" aria-label={`Eliminar acceso de ${a.email}`} onClick={() => setRemove(a)}><Trash2 /></Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Dialog open={Boolean(action)} onOpenChange={(o) => !o && !busy && setAction(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{action ? `${etiqueta[action.estado]}: ${action.acceso.local_nombre}` : ""}</DialogTitle>
            <DialogDescription>{action?.estado === "aprobado" ? "El cliente podrá editar su página desde ahora." : "Podés dejar una nota interna (el cliente no la ve)."}</DialogDescription>
          </DialogHeader>
          <Field label="Nota interna (opcional)">
            <input className="field-input" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. Pagó por transferencia el 15/12" />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAction(null)}>Cancelar</Button>
            <Button type="button" disabled={busy} onClick={() => void apply()}>{busy ? <Busy /> : <Check />}Confirmar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(remove)} onOpenChange={(o) => !o && !busy && setRemove(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Eliminar este acceso?</DialogTitle>
            <DialogDescription>{remove?.email} dejará de tener acceso a {remove?.local_nombre} y el local queda libre para otra solicitud.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRemove(null)}>Cancelar</Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={() => void erase()}>{busy ? <Busy /> : <Trash2 />}Eliminar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
