import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LayoutGrid,
  Users,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Sun,
  Moon,
  LogOut,
  ChevronRight,
  Radio,
  ArrowUpRight,
  QrCode,
  UserCheck,
  History,
} from "lucide-react";
import { Button } from "./ui/button";
import { Brand, Loading, ErrorState } from "./common";
import { getSession, signOut, misAccesos, listAccesos } from "@/lib/api";
import { toast } from "sonner";
export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [light, setLight] = useState(false);
  const navigate = useNavigate();
  const client = useQueryClient();
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const user = useQuery({ queryKey: ["session"], queryFn: getSession });
  useEffect(() => {
    const saved = localStorage.getItem("dbx-theme") === "light";
    setLight(saved);
    document.documentElement.classList.toggle("light", saved);
  }, []);
  useEffect(() => {
    if (user.isSuccess && !user.data) void navigate({ to: "/login" });
  }, [user.isSuccess, user.data, navigate]);
  useEffect(() => {
    setMobile(false);
  }, [pathname]);
  const isCliente = user.data?.role === "cliente";
  const accesos = useQuery({ queryKey: ["mis-accesos"], queryFn: misAccesos, enabled: isCliente });
  const solicitudes = useQuery({
    queryKey: ["accesos"],
    queryFn: listAccesos,
    enabled: user.data?.role === "admin",
  });
  const pendientes = solicitudes.data?.filter((a) => a.estado === "pendiente").length ?? 0;
  useEffect(() => {
    const first = accesos.data?.[0];
    if (isCliente && first) void navigate({ to: "/$slug/edit", params: { slug: first.slug } });
  }, [isCliente, accesos.data, navigate]);
  const toggleTheme = () => {
    const next = !light;
    setLight(next);
    document.documentElement.classList.toggle("light", next);
    localStorage.setItem("dbx-theme", next ? "light" : "dark");
  };
  const logout = async () => {
    try {
      await signOut();
      client.clear();
      await navigate({ to: "/login" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos cerrar la sesión.");
    }
  };
  if (user.isPending) return <Loading full />;
  if (user.isError)
    return <ErrorState message={user.error.message} retry={() => void user.refetch()} />;
  if (!user.data || user.data.role === "cliente") return <Loading full />;
  const isDashboard = pathname === "/" || pathname === "/admin";
  return (
    <div className="min-h-screen">
      {mobile && (
        <div className="fixed inset-0 z-20 bg-overlay md:hidden" onClick={() => setMobile(false)} />
      )}
      <aside className={`sidebar ${collapsed ? "collapsed" : ""} ${mobile ? "mobile-open" : ""}`}>
        <div className="flex h-[88px] items-center justify-between px-6">
          <Brand />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobile(false)}
            aria-label="Cerrar menú"
            className="md:hidden"
          >
            <X />
          </Button>
        </div>
        {(!collapsed || mobile) && (
          <div className="px-6 pb-8">
            <p className="font-display text-sm font-semibold">Digital Business X</p>
            <p className="mt-1 text-[10px] text-muted-foreground">
              Tecnología y soluciones digitales
            </p>
          </div>
        )}
        <div className="px-3">
          {(!collapsed || mobile) && <p className="eyebrow px-3 pb-3">Workspace</p>}
          <nav className="space-y-1">
            <Link
              to="/admin"
              className={`nav-item ${isDashboard ? "active" : ""}`}
              title="Mis locales"
            >
              <LayoutGrid />
              {(!collapsed || mobile) && (
                <>
                  <span>Mis locales</span>
                  <span className="ml-auto text-[10px] text-muted-foreground">NFC</span>
                </>
              )}
            </Link>
            <Link
              to="/admin/qr"
              className={`nav-item ${pathname.startsWith("/admin/qr") ? "active" : ""}`}
              title="QR dinámicos"
            >
              <QrCode />
              {(!collapsed || mobile) && <span>QR dinámicos</span>}
            </Link>
            {user.data.role === "admin" && (
              <Link
                to="/admin/clientes"
                className={`nav-item ${pathname.startsWith("/admin/clientes") ? "active" : ""}`}
                title="Clientes"
              >
                <UserCheck />
                {(!collapsed || mobile) && (
                  <>
                    <span>Clientes</span>
                    {pendientes > 0 && (
                      <span className="ml-auto rounded bg-primary px-1.5 text-[10px] text-primary-foreground">{pendientes}</span>
                    )}
                  </>
                )}
              </Link>
            )}
            {user.data.role === "admin" && (
              <Link
                to="/admin/actividad"
                className={`nav-item ${pathname.startsWith("/admin/actividad") ? "active" : ""}`}
                title="Actividad"
              >
                <History />
                {(!collapsed || mobile) && <span>Actividad</span>}
              </Link>
            )}
            {user.data.role === "admin" && (
              <Link
                to="/admin/equipo"
                className={`nav-item ${pathname === "/admin/equipo" ? "active" : ""}`}
                title="Equipo"
              >
                <Users />
                {(!collapsed || mobile) && <span>Equipo</span>}
              </Link>
            )}
          </nav>
        </div>
        <div className="mt-auto">
          {(!collapsed || mobile) && (
            <div className="relative mx-6 mb-7 overflow-hidden border-t pt-6 pb-11">
              <Radio className="mb-3 size-5 text-muted-foreground" />
              <p className="font-display text-sm">
                Pequeñas tarjetas.
                <br />
                Grandes conexiones.
              </p>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Tu mundo digital, a un toque.
              </p>
              <div className="orbit-decoration" />
            </div>
          )}
          <div className="flex items-center gap-3 border-t px-4 py-5">
            <div className="grid size-8 shrink-0 place-items-center rounded-full border bg-secondary font-display text-xs">
              DX
            </div>
            {(!collapsed || mobile) && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium">{user.data.email}</p>
                <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                  {user.data.role === "admin" ? "Administrador" : "Editor"}
                </p>
              </div>
            )}
            {(!collapsed || mobile) && (
              <Button
                variant="ghost"
                size="icon"
                onClick={logout}
                title="Cerrar sesión"
                aria-label="Cerrar sesión"
              >
                <LogOut className="size-4" />
              </Button>
            )}
          </div>
        </div>
      </aside>
      <div className={`panel-content ${collapsed ? "collapsed" : ""}`}>
        <header className="grid h-[70px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b px-5 md:px-9">
          <div className="flex min-w-0 items-center gap-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                if (window.innerWidth < 768) setMobile(!mobile);
                else setCollapsed(!collapsed);
              }}
              aria-label="Alternar menú"
              title="Alternar menú"
            >
              {mobile ? (
                <X />
              ) : collapsed ? (
                <PanelLeftOpen />
              ) : (
                <>
                  <PanelLeftClose className="hidden md:block" />
                  <Menu className="md:hidden" />
                </>
              )}
            </Button>
            <span className="hidden text-xs text-muted-foreground sm:inline">Workspace</span>
            <ChevronRight className="hidden size-3 text-muted-foreground sm:block" />
            <span className="truncate text-xs">
              {pathname === "/admin/equipo"
                ? "Equipo"
                : pathname.startsWith("/admin/clientes")
                  ? "Clientes"
                  : pathname.startsWith("/admin/actividad")
                    ? "Actividad"
                    : pathname.startsWith("/admin/qr")
                  ? "QR dinámicos"
                  : pathname.includes("nuevo")
                  ? "Nuevo local"
                  : pathname.includes("editar")
                    ? "Editar local"
                    : "Mis locales"}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-4">
            <span className="hidden items-center gap-2 text-[11px] text-muted-foreground sm:flex">
              <span className="size-1.5 rounded-full bg-success" />
              {user.data.email}
            </span>
            <div className="h-5 border-l" />
            <Button
              variant="ghost"
              size="icon"
              title={light ? "Usar tema oscuro" : "Usar tema claro"}
              aria-label={light ? "Usar tema oscuro" : "Usar tema claro"}
              onClick={toggleTheme}
            >
              {light ? <Moon /> : <Sun />}
            </Button>
            <div className="grid size-8 place-items-center rounded-full border bg-secondary text-[10px]">
              DX
            </div>
          </div>
        </header>
        <main className="page-width fade-in">{children}</main>
      </div>
    </div>
  );
}
