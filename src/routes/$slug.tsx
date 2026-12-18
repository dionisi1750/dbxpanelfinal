import { useEffect, useRef } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ScanLine, Loader2, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getLocalBySlug, registerScan } from "@/lib/api";
import { MiniPage, googleReview, safeLink } from "@/components/mini-page";
import { Brand, ErrorState, MiniAvatar } from "@/components/common";
import { useMarca } from "@/lib/marca";
import { pageHead } from "@/lib/meta";
export const Route = createFileRoute("/$slug")({
  head: ({ params }) =>
    pageHead(
      params.slug
        .split("-")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" "),
      "Conectá con tu local: reseñas de Google, redes, WhatsApp y ubicación.",
    ),
  component: PublicPage,
});
function PublicPage() {
  const { slug } = Route.useParams();
  const query = useQuery({
    queryKey: ["public-local", slug],
    queryFn: () => getLocalBySlug(slug),
    retry: 1,
  });
  const scanned = useRef("");
  const local = query.data;
  useMarca(local);
  useEffect(() => {
    if (!local || scanned.current === local.id) return;
    scanned.current = local.id;
    void registerScan(local.id).catch(() => {});
  }, [local]);
  useEffect(() => {
    if (!local || local.modulo !== 1) return;
    const link = googleReview(local);
    if (!link || safeLink(link) === "#") return;
    const timeout = setTimeout(() => {
      window.location.assign(link);
    }, 1800);
    return () => clearTimeout(timeout);
  }, [local]);
  if (query.isPending)
    return (
      <div
        role="status"
        aria-label="Cargando local"
        className="flex min-h-dvh items-center justify-center"
      >
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  if (query.isError)
    return (
      <div className="min-h-dvh px-6">
        <ErrorState message={query.error.message} retry={() => void query.refetch()} />
      </div>
    );
  if (!local)
    return (
      <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 text-center">
        <div className="login-orbit" />
        <div className="relative bg-background p-7">
          <div className="mb-10 flex justify-center">
            <Brand />
          </div>
          <span className="font-display text-[80px] font-medium text-muted-foreground">404</span>
          <h1 className="mt-3 text-2xl font-semibold">Esta conexión no está disponible.</h1>
          <p className="mx-auto mt-4 max-w-sm text-sm text-muted-foreground">
            El local no existe o su página está desactivada.
            <br />
            Comprobá el enlace de tu tarjeta.
          </p>
          <Button asChild className="mt-7" variant="outline">
            <Link to="/">
              Volver al inicio
              <ArrowRight />
            </Link>
          </Button>
        </div>
        <p className="absolute bottom-7 text-[10px] text-muted-foreground">
          Hecho con Digital Business X
        </p>
      </div>
    );
  if (local.modulo === 1)
    return (
      <div className={`mini-page design-${local.diseno}`}>
        <div className="mini-inner pt-12 text-center">
          <MiniAvatar nombre={local.nombre} logo_url={local.logo_url} />
          <h1 className="mt-6">{local.nombre}</h1>
          <Loader2 className="mx-auto mt-10 size-6 animate-spin" />
          <p className="mt-5 text-sm opacity-75">Te llevamos a Google Reseñas...</p>
          <Button asChild className="mini-link mt-8">
            <a href={safeLink(googleReview(local))}>
              Abrir Google Reseñas
              <ExternalLink />
            </a>
          </Button>
          <p className="mt-16 text-[10px] opacity-50">Hecho con Digital Business X</p>
        </div>
      </div>
    );
  return <MiniPage key={local.id} local={local} />;
}
