import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  ScanLine,
  Pencil,
  Copy,
  MoreHorizontal,
  Trash2,
  Download,
  Link2,
  Power,
  ExternalLink,
  QrCode,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "./ui/dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "./ui/dropdown-menu";
import { Busy, ErrorState, Loading } from "./common";
import { QRPreview } from "./qr-preview";
import { QRStats } from "./qr-stats";
import { qrLink } from "@/lib/mini-utils";
import { downloadQR } from "@/lib/qr-render";
import { listQRs, listLocales, deleteQR, duplicateQR, updateQR, reiniciarQR, getSession } from "@/lib/api";
import type { QR } from "@/lib/types";

const number = (n: number) => new Intl.NumberFormat("es-AR").format(n);

export function QRList() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["qrs"], queryFn: listQRs });
  const locales = useQuery({ queryKey: ["locales"], queryFn: listLocales });
  const session = useQuery({ queryKey: ["session"], queryFn: getSession });
  const isAdmin = session.data?.role === "admin";
  const [remove, setRemove] = useState<QR | null>(null);
  const [reset, setReset] = useState<QR | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["qrs"] }),
      client.invalidateQueries({ queryKey: ["qr-stats"] }),
    ]);
  };
  const run = async (action: () => Promise<unknown>, ok: string, fallback: string) => {
    setBusy(true);
    try {
      await action();
      await refresh();
      toast.success(ok);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : fallback);
    } finally {
      setBusy(false);
    }
  };
  const copy = async (qr: QR) => {
    try {
      await navigator.clipboard.writeText(qrLink(qr.slug));
      toast.success("Enlace copiado");
    } catch {
      toast.error("No pudimos copiar el enlace. Probá desde otro navegador.");
    }
  };
  const download = async (qr: QR, format: "png" | "svg" | "pdf") => {
    try {
      await downloadQR(qrLink(qr.slug), qr.estilo, qr.slug, format);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos descargar el QR.");
    }
  };
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState message={query.error.message} retry={() => void query.refetch()} />;
  const localName = (qr: QR) =>
    qr.estilo.sin_asignar
      ? "Esperando activación (escanealo con tu sesión de admin)"
      : qr.tipo === "local"
      ? (locales.data?.find((l) => l.id === qr.local_id)?.nombre ?? "Local")
      : qr.destino_url.replace(/^https?:\/\//, "");
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
        <div className="min-w-0">
          <p className="eyebrow mb-3">Conexiones que evolucionan</p>
          <h1 className="text-[30px] font-semibold leading-tight">
            QR dinámicos
            <span className="ml-3 align-middle rounded border bg-secondary px-2 py-0.5 font-sans text-xs font-normal text-muted-foreground">
              {query.data.length}
            </span>
          </h1>
          <p className="mt-2 text-[13px] text-muted-foreground">
            Imprimí una vez, cambiá el destino cuando quieras.
          </p>
        </div>
        <Button asChild className="h-11 px-4 sm:px-5">
          <Link to="/admin/qr/nuevo">
            <Plus />
            <span className="hidden sm:inline">Crear QR</span>
            <span className="sm:hidden">Crear</span>
          </Link>
        </Button>
      </div>
      {query.data.length > 0 && <QRStats />}
      {query.data.length === 0 ? (
        <div className="mt-10 rounded-lg border border-dashed py-16 text-center">
          <QrCode className="mx-auto mb-4 size-8 text-muted-foreground" />
          <h2 className="text-xl font-semibold">Todavía no creaste ningún QR</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
            Un QR dinámico apunta siempre al mismo enlace corto. Después elegís a dónde lleva.
          </p>
          <Button asChild className="mt-6">
            <Link to="/admin/qr/nuevo">
              <Plus />
              Crear mi primer QR
            </Link>
          </Button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {query.data.map((qr) => (
            <article className={`local-card ${qr.activo ? "" : "opacity-60"}`} key={qr.id}>
              <div className="flex justify-center border-b bg-surface p-5">
                <QRPreview data={qrLink(qr.slug)} estilo={qr.estilo} small />
              </div>
              <div className="p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-[15px] font-semibold">{qr.nombre}</h3>
                    <p className="mt-1 truncate text-[10px] text-muted-foreground">/q/{qr.slug}</p>
                    <p className="mt-2 flex items-center gap-1.5 truncate text-[11px] text-muted-foreground">
                      <ExternalLink className="size-3 shrink-0" />
                      <span className="truncate">{localName(qr)}</span>
                    </p>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Más acciones para ${qr.nombre}`}
                        className="size-7"
                      >
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem asChild>
                        <Link to="/admin/qr/editar/$id" params={{ id: qr.id }}>
                          <Pencil />
                          Editar destino y diseño
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => void copy(qr)}>
                        <Link2 />
                        Copiar enlace
                      </DropdownMenuItem>
                      {(["png", "svg", "pdf"] as const).map((f) => (
                        <DropdownMenuItem key={f} onSelect={() => void download(qr, f)}>
                          <Download />
                          Descargar {f.toUpperCase()}
                        </DropdownMenuItem>
                      ))}
                      <DropdownMenuItem
                        disabled={busy}
                        onSelect={() => void run(() => duplicateQR(qr.id), "QR duplicado", "No pudimos duplicar el QR.")}
                      >
                        <Copy />
                        Duplicar
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={busy}
                        onSelect={() =>
                          void run(
                            () => updateQR(qr.id, { ...qr, activo: !qr.activo }),
                            qr.activo ? "QR desactivado" : "QR activado",
                            "No pudimos cambiar el estado.",
                          )
                        }
                      >
                        <Power />
                        {qr.activo ? "Desactivar" : "Activar"}
                      </DropdownMenuItem>
                      {isAdmin && !qr.estilo.sin_asignar && (
                        <DropdownMenuItem onSelect={() => setReset(qr)}>
                          <RotateCcw />
                          Volver a dejar sin activar
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-destructive" onSelect={() => setRemove(qr)}>
                        <Trash2 />
                        Eliminar
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                  <span className="rounded border bg-surface px-2 py-1 text-[9px]">
                    {qr.estilo.sin_asignar ? "Sin activar" : qr.activo ? "Activo" : "Inactivo"}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <ScanLine className="size-3.5" />
                    <strong className="font-medium text-foreground">{number(qr.escaneos_total)}</strong>
                    escaneos
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      <Dialog open={Boolean(remove)} onOpenChange={(open) => !open && !busy && setRemove(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Eliminar {remove?.nombre}?</DialogTitle>
            <DialogDescription>
              El QR impreso dejará de funcionar y se borra su historial de escaneos. Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRemove(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() => {
                if (!remove) return;
                void run(() => deleteQR(remove.id), "QR eliminado", "No pudimos eliminar el QR.").then(() =>
                  setRemove(null),
                );
              }}
            >
              {busy ? <Busy /> : <Trash2 />}
              Eliminar QR
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(reset)} onOpenChange={(open) => !open && !busy && setReset(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Volver a dejar {reset?.nombre} sin activar?</DialogTitle>
            <DialogDescription>
              La próxima vez que alguien la escanee con tu sesión de admin, vas a poder configurarla de nuevo. El QR impreso
              no cambia. Se borra su historial de escaneos y las demás personas verán “Este QR todavía no está activado”.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReset(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!reset) return;
                void run(() => reiniciarQR(reset.slug), "Placa lista para activarse de nuevo", "No pudimos reiniciar el QR.").then(() =>
                  setReset(null),
                );
              }}
            >
              {busy ? <Busy /> : <RotateCcw />}
              Dejar sin activar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
