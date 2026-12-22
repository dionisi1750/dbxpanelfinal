import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  ArrowUpRight,
  ScanLine,
  Store,
  TrendingUp,
  Search,
  ChevronDown,
  Pencil,
  ExternalLink,
  Copy,
  MoreHorizontal,
  QrCode,
  Trash2,
  Layers,
  Check,
  Radio,
  Star,
  Download,
  Link2,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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
import { Cartera } from "./admin-cartera";
import { Footer, MiniAvatar, Loading, ErrorState, localLink, Busy } from "./common";
import { listLocales, getStats, duplicateLocal, deleteLocal } from "@/lib/api";
import type { Local } from "@/lib/types";
const number = (n: number) => new Intl.NumberFormat("es-AR").format(n);
export function Dashboard() {
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("todos");
  const [remove, setRemove] = useState<Local | null>(null);
  const [qr, setQr] = useState<{ local: Local; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const locales = useQuery({ queryKey: ["locales"], queryFn: listLocales });
  const stats = useQuery({ queryKey: ["stats"], queryFn: () => getStats() });
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ["locales"] });
    void client.invalidateQueries({ queryKey: ["stats"] });
  };
  const copyLink = async (local: Local) => {
    try {
      await navigator.clipboard.writeText(localLink(local.slug));
      toast.success("Enlace copiado");
    } catch {
      toast.error("No se pudo copiar el enlace. Intentá desde otro navegador.");
    }
  };
  const duplicate = async (local: Local) => {
    setBusy(true);
    try {
      await duplicateLocal(local.id);
      refresh();
      toast.success("Local duplicado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos duplicar el local.");
    } finally {
      setBusy(false);
    }
  };
  const showQr = async (local: Local) => {
    try {
      const QR = await import("qrcode");
      const url = await QR.toDataURL(localLink(local.slug), {
        width: 800,
        margin: 3,
        errorCorrectionLevel: "H",
      });
      setQr({ local, url });
    } catch {
      toast.error("No pudimos generar el QR. Volvé a intentar.");
    }
  };
  const confirmRemove = async () => {
    if (!remove) return;
    setBusy(true);
    try {
      await deleteLocal(remove.id);
      refresh();
      setRemove(null);
      toast.success("Local eliminado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos eliminar el local.");
    } finally {
      setBusy(false);
    }
  };
  if (locales.isPending || stats.isPending) return <Loading />;
  if (locales.isError || stats.isError)
    return (
      <ErrorState
        message={locales.error?.message || stats.error?.message || "Error inesperado"}
        retry={() => {
          void locales.refetch();
          void stats.refetch();
        }}
      />
    );
  const visible = locales.data.filter(
    (l) =>
      l.nombre.toLowerCase().includes(search.toLowerCase()) &&
      (filter === "todos" || String(l.modulo) === filter),
  );
  const active = locales.data.filter((l) => l.activo).length;
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
        <div className="min-w-0">
          <p className="eyebrow mb-3">Tu universo digital</p>
          <h1 className="text-[30px] font-semibold leading-tight">
            Mis locales
            <span className="ml-3 align-middle rounded border bg-secondary px-2 py-0.5 font-sans text-xs font-normal text-muted-foreground">
              {locales.data.length}
            </span>
          </h1>
          <p className="mt-2 text-[13px] text-muted-foreground">
            Cada local, una nueva conexión con tus clientes.
          </p>
        </div>
        <Button asChild className="h-11 px-4 sm:px-5">
          <Link to="/admin/nuevo">
            <Plus />
            <span className="hidden sm:inline">Crear local</span>
            <span className="sm:hidden">Crear</span>
          </Link>
        </Button>
      </div>
      <section className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3" aria-label="Estadísticas">
        <div className="stat-tile">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Escaneos totales</span>
            <ScanLine className="size-4" />
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <p className="stat-number">{number(stats.data.total)}</p>
            <span className="flex items-center gap-1.5 rounded bg-success-soft px-2 py-1 text-[10px] text-success">
              <TrendingUp className="size-3" />
              Acumulados
            </span>
          </div>
        </div>
        <div className="stat-tile">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Últimos 30 días</span>
            <TrendingUp className="size-4" />
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <p className="stat-number">{number(stats.data.last30Days)}</p>
            <span className="pb-1 text-[10px] text-muted-foreground">escaneos de tarjetas</span>
          </div>
        </div>
        <div className="stat-tile">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Locales activos</span>
            <Store className="size-4" />
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <p className="stat-number">
              {number(active)}
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                / {locales.data.length}
              </span>
            </p>
            <span className="flex items-center gap-1.5 pb-1 text-[10px] text-muted-foreground">
              <span className="size-1.5 rounded-full bg-success" />
              En línea
            </span>
          </div>
        </div>
      </section>
      <Cartera locales={locales.data} />
      <section className="chart-section mt-5" aria-label="Gráfico de escaneos por día">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div>
            <h2 className="text-sm font-medium">Actividad de tus tarjetas</h2>
            <p className="mt-1 text-[11px] text-muted-foreground">Cada toque cuenta.</p>
          </div>
          <span className="flex items-center gap-2 rounded border px-3 py-2 text-[10px] text-muted-foreground">
            <span className="size-1.5 rounded-full bg-chart" />
            Últimos 30 días
          </span>
        </div>
        <div className="mt-5 h-[136px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={stats.data.porDia} margin={{ top: 5, right: 7, left: -25, bottom: 0 }}>
              <defs>
                <linearGradient id="chartArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart)" stopOpacity={0.12} />
                  <stop offset="100%" stopColor="var(--chart)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
              <XAxis
                dataKey="fecha"
                tickFormatter={(v) =>
                  new Date(`${v}T12:00:00`).toLocaleDateString("es-AR", {
                    day: "numeric",
                    month: "short",
                  })
                }
                interval={6}
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                dy={8}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                tickCount={4}
              />
              <Tooltip
                content={({ active, payload, label }) =>
                  active && payload?.length ? (
                    <div className="rounded-md border bg-popover p-3 text-xs shadow-md">
                      <p className="text-muted-foreground">{String(label)}</p>
                      <p className="mt-1">{String(payload[0]?.value)} escaneos</p>
                    </div>
                  ) : null
                }
              />
              <Area
                type="monotone"
                dataKey="cantidad"
                stroke="var(--chart)"
                strokeWidth={2}
                fill="url(#chartArea)"
                animationDuration={600}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
      <section className="mt-8">
        <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold">Todos los locales</h2>
            <span className="text-xs text-muted-foreground">{visible.length}</span>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
            <div className="relative min-w-0">
              <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
              <input
                aria-label="Buscar locales"
                placeholder="Buscar un local..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="field-input h-10 pl-9 sm:w-56"
              />
            </div>
            <select
              aria-label="Filtrar por módulo"
              className="field-input h-10 w-auto max-w-40 text-xs"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="todos">Todos los módulos</option>
              <option value="1">Reseña directa</option>
              <option value="2">Mini página</option>
            </select>
          </div>
        </div>
        {visible.length ? (
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((local) => (
              <article className="local-card" key={local.id}>
                <div className={`card-cover design-${local.diseno}`}>
                  <span
                    className={`absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-full border border-current/15 bg-mini-transparent px-2 py-1 text-[9px] ${!local.activo ? "opacity-50" : ""}`}
                  >
                    <span
                      className={`size-1 rounded-full ${local.activo ? "bg-success" : "bg-muted-foreground"}`}
                    />
                    {local.activo ? "Activo" : "Inactivo"}
                  </span>
                  <div className="cover-mini">
                    <MiniAvatar nombre={local.nombre} logo_url={local.logo_url} />
                    <h3>{local.nombre}</h3>
                    <p>
                      {local.modulo === 1
                        ? "Tu opinión nos ayuda a crecer"
                        : "Nos encanta tenerte por acá."}
                    </p>
                    <div className="cover-mini-link">
                      <Star className="size-2" />
                      Dejar una reseña en Google
                    </div>
                  </div>
                  <span className="absolute bottom-3 right-3 text-[8px] opacity-50">
                    DIGITAL BUSINESS X
                  </span>
                </div>
                <div className="p-4">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-[15px] font-semibold">{local.nombre}</h3>
                      <p className="mt-1 truncate text-[10px] text-muted-foreground">
                        /{local.slug}
                      </p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Más acciones para ${local.nombre}`}
                          className="size-7"
                        >
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem disabled={busy} onSelect={() => void duplicate(local)}>
                          <Copy />
                          Duplicar local
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link to="/admin/qr/nuevo" search={{ localId: local.id }}>
                            <QrCode />
                            Crear QR dinámico
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => void showQr(local)}>
                          <QrCode />
                          Descargar QR
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-destructive"
                          onSelect={() => setRemove(local)}
                        >
                          <Trash2 />
                          Eliminar local
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 rounded border bg-surface px-2 py-1 text-[9px] text-muted-foreground">
                      {local.modulo === 1 ? (
                        <Star className="size-3" />
                      ) : (
                        <Layers className="size-3" />
                      )}
                      {local.modulo === 1 ? "Reseña directa" : "Mini página"}
                    </span>
                    <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <ScanLine className="size-3.5" />
                      <strong className="font-medium text-foreground">
                        {number(local.escaneos_total)}
                      </strong>{" "}
                      escaneos
                    </span>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t pt-3">
                    <Button asChild variant="ghost" size="sm" className="h-7 px-0 text-[11px]">
                      <Link to="/admin/editar/$id" params={{ id: local.id }}>
                        <Pencil className="size-3" />
                        Editar local
                      </Link>
                    </Button>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        onClick={() => void copyLink(local)}
                        title="Copiar enlace"
                        aria-label={`Copiar enlace de ${local.nombre}`}
                      >
                        <Link2 className="size-3.5" />
                      </Button>
                      <Button
                        asChild
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        title="Ver mini página"
                      >
                        <Link
                          to="/$slug"
                          params={{ slug: local.slug }}
                          aria-label={`Ver ${local.nombre}`}
                        >
                          <ArrowUpRight className="size-4" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
            <Button
              asChild
              variant="ghost"
              className="flex min-h-[295px] h-full flex-col gap-3 border border-dashed border-border text-muted-foreground hover:border-ring"
            >
              <Link to="/admin/nuevo">
                <div className="grid size-10 place-items-center rounded-full border">
                  <Plus className="size-5" />
                </div>
                <span className="text-sm">Sumá un nuevo local</span>
                <span className="text-[10px] font-normal">
                  Una tarjeta. Infinitas posibilidades.
                </span>
              </Link>
            </Button>
          </div>
        ) : (
          <div className="py-20 text-center">
            <Store className="mx-auto mb-5 size-8 text-muted-foreground" />
            <h2 className="text-xl">
              {locales.data.length
                ? "No encontramos coincidencias"
                : "Todavía no creaste ningún local"}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {locales.data.length
                ? "Probá con otro nombre o módulo."
                : "Tu próxima conexión empieza acá."}
            </p>
            {locales.data.length ? (
              <Button
                variant="outline"
                className="mt-5"
                onClick={() => {
                  setSearch("");
                  setFilter("todos");
                }}
              >
                Limpiar filtros
              </Button>
            ) : (
              <Button asChild className="mt-5">
                <Link to="/admin/nuevo">
                  <Plus />
                  Crear local
                </Link>
              </Button>
            )}
          </div>
        )}
      </section>
      <Footer />
      <Dialog
        open={Boolean(remove)}
        onOpenChange={(v) => {
          if (!v && !busy) setRemove(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Eliminar {remove?.nombre}?</DialogTitle>
            <DialogDescription>
              La tarjeta dejará de abrir este local. Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setRemove(null)}>
              Cancelar
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => void confirmRemove()}>
              {busy ? <Busy /> : <Trash2 />}Eliminar local
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(qr)}
        onOpenChange={(v) => {
          if (!v) setQr(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>QR de {qr?.local.nombre}</DialogTitle>
            <DialogDescription>Una conexión directa con tu local.</DialogDescription>
          </DialogHeader>
          {qr && (
            <>
              <img
                src={qr.url}
                alt={`Código QR de ${qr.local.nombre}`}
                className="mx-auto w-56 rounded-md"
              />
              <p className="break-all text-center text-xs text-muted-foreground">
                {localLink(qr.local.slug)}
              </p>
              <Button asChild>
                <a href={qr.url} download={`${qr.local.slug}-qr.png`}>
                  <Download />
                  Descargar PNG
                </a>
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
