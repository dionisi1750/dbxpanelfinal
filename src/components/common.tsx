import type { CSSProperties, ReactNode } from "react";
import { AlertCircle, Loader2, ArrowUpRight } from "lucide-react";
import { Button } from "./ui/button";
import { baseURL } from "@/lib/mini-utils";
import type { ConfigVisual } from "@/lib/types";
export function Brand({ large = false }: { large?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <img
        src="/dbx-logo.png"
        alt="Digital Business X"
        className={`brand-logo shrink-0 ${large ? "w-28 h-16" : ""}`}
      />
      {large && (
        <div className="min-w-0">
          <p className="font-display text-lg font-semibold">Digital Business X</p>
          <p className="text-xs text-muted-foreground">Tecnología y soluciones digitales</p>
        </div>
      )}
    </div>
  );
}
export function Loading({ full = false }: { full?: boolean }) {
  return (
    <div className={`space-y-5 ${full ? "p-8" : ""}`} role="status" aria-label="Cargando">
      <div className="h-8 w-48 rounded bg-muted animate-pulse" />
      <div className="grid grid-cols-3 gap-4">
        {[1, 2, 3].map((n) => (
          <div key={n} className="h-28 rounded-lg bg-muted animate-pulse" />
        ))}
      </div>
      <div className="h-48 rounded-lg bg-muted animate-pulse" />
    </div>
  );
}
export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="py-16 text-center">
      <AlertCircle className="mx-auto mb-4 size-7 text-destructive" />
      <h2 className="text-xl">No pudimos cargar esta información</h2>
      <p className="mt-2 text-muted-foreground">{message}</p>
      {retry && (
        <Button variant="outline" className="mt-5" onClick={retry}>
          Volver a intentar
        </Button>
      )}
    </div>
  );
}
export function Busy({ children }: { children?: ReactNode }) {
  return (
    <>
      <Loader2 className="size-4 animate-spin" />
      {children}
    </>
  );
}
export function MiniAvatar({
  nombre,
  logo_url,
  logo,
}: {
  nombre: string;
  logo_url: string;
  logo?: ConfigVisual["logo"];
}) {
  const custom = logo
    ? `${logo.forma === "diseno" ? "" : `logo-${logo.forma}`} ${logo.borde ? "" : "sin-borde"}`
    : "";
  return (
    <div
      className={`mini-avatar ${custom}`}
      style={logo ? ({ "--logo-size": `${logo.tam}px` } as CSSProperties) : undefined}
    >
      {logo_url ? (
        <img src={logo_url} alt={nombre} />
      ) : (
        nombre
          .split(" ")
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0])
          .join("") || "DB"
      )}
    </div>
  );
}
export function Footer() {
  return (
    <footer className="mt-9 flex flex-wrap items-center justify-between gap-2 border-t py-5 text-[11px] text-muted-foreground">
      <span>© {new Date().getFullYear()} Digital Business X</span>
      <span className="flex items-center gap-1.5">
        Tecnología que conecta <ArrowUpRight className="size-3" />
      </span>
    </footer>
  );
}
export function localLink(slug: string) {
  return `${baseURL()}/${slug}`;
}
