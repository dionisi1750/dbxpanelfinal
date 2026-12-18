import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, Link2, Loader2, MessageCircle, Star, Store } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Brand, Busy, ErrorState, Loading } from "@/components/common";
import { activarPlacaPublica, activarQR, getSession, listLocales, listLocalesPublicos, registerQRScan, reiniciarQR, resolveQR } from "@/lib/api";
import { soporteLink } from "@/lib/whatsapp";

export const Route = createFileRoute("/q/$slug")({
  head: () => ({ meta: [{ title: "Redirigiendo… · Digital Business X" }, { name: "robots", content: "noindex" }] }),
  component: QRRedirect,
});

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <div className="login-orbit" />
      <div className="relative w-full max-w-[380px] bg-background p-7">
        <div className="mb-10 flex justify-center">
          <Brand />
        </div>
        {children}
      </div>
    </div>
  );
}

function QRRedirect() {
  const { slug } = Route.useParams();
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ["qr-resolve", slug], queryFn: () => resolveQR(slug), retry: 1, gcTime: 0 });
  const done = useRef("");
  const target = query.data;
  useEffect(() => {
    if (!target || target.kind === "sin_asignar" || done.current === target.id) return;
    done.current = target.id;
    void (async () => {
      // Registramos el escaneo, pero sin hacer esperar a la persona más de un instante.
      await Promise.race([registerQRScan(target.id).catch(() => {}), new Promise((r) => setTimeout(r, 900))]);
      if (target.kind === "local") await navigate({ to: "/$slug", params: { slug: target.target }, replace: true });
      else window.location.replace(target.target);
    })();
  }, [target, navigate]);

  if (query.isError)
    return (
      <div className="min-h-dvh px-6">
        <ErrorState message={query.error.message} retry={() => void query.refetch()} />
      </div>
    );
  if (query.isSuccess && !query.data)
    return (
      <Centered>
        <h1 className="text-2xl font-semibold">Este QR no está disponible.</h1>
        <p className="mx-auto mt-4 max-w-sm text-sm text-muted-foreground">
          El enlace no existe o fue desactivado. Consultá con quien te lo entregó.
        </p>
        <Button asChild className="mt-7" variant="outline">
          <Link to="/">
            Ir al inicio
            <ArrowRight />
          </Link>
        </Button>
      </Centered>
    );
  if (target?.kind === "sin_asignar") return <PlacaSinActivar slug={slug} />;
  return (
    <div role="status" aria-label="Redirigiendo" className="flex min-h-dvh flex-col items-center justify-center gap-4">
      <Brand />
      <Loader2 className="size-6 animate-spin text-muted-foreground" />
    </div>
  );
}

/** Placa impresa que todavía no tiene destino: el admin la activa con su sesión, el resto con el código. */
function PlacaSinActivar({ slug }: { slug: string }) {
  const session = useQuery({ queryKey: ["session"], queryFn: getSession });
  if (session.isPending)
    return (
      <Centered>
        <Loading />
      </Centered>
    );
  if (session.data?.role === "admin") return <ActivarPlaca slug={slug} />;
  return <ActivarConCodigo slug={slug} />;
}

type Opcion = "local" | "resena" | "url";

const OPCIONES = [
  { id: "local", texto: "Mini página de mi local", Icono: Store },
  { id: "resena", texto: "Reseñas de Google", Icono: Star },
  { id: "url", texto: "Otro enlace (web, Instagram, menú…)", Icono: Link2 },
] as const;

/** Activación sin cuenta: pide el código y deja elegir el destino. */
function ActivarConCodigo({ slug }: { slug: string }) {
  const [opcion, setOpcion] = useState<Opcion>("local");
  const [localId, setLocalId] = useState("");
  const [url, setUrl] = useState("");
  const [codigo, setCodigo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listo, setListo] = useState(false);
  const locales = useQuery({ queryKey: ["locales-publicos"], queryFn: listLocalesPublicos });
  const falta = !codigo.trim() || (opcion === "local" ? !localId : !url.trim());

  const activar = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const u = url.trim();
      await activarPlacaPublica(slug, codigo, opcion === "local" ? { localId } : { url: /^https?:\/\//i.test(u) ? u : `https://${u}` });
      setListo(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos activar la placa.");
    } finally {
      setBusy(false);
    }
  };

  if (listo)
    return (
      <Centered>
        <div className="mx-auto mb-5 grid size-12 place-items-center rounded-full bg-primary text-primary-foreground">
          <Check />
        </div>
        <h1 className="text-2xl font-semibold">¡Placa activada!</h1>
        <p className="mt-4 text-sm text-muted-foreground">Ya quedó lista para escanear.</p>
        <Button className="mt-7" onClick={() => window.location.reload()}>
          Probar ahora
        </Button>
      </Centered>
    );

  return (
    <Centered>
      <p className="eyebrow mb-3">{slug}</p>
      <h1 className="text-2xl font-semibold">Activá tu placa</h1>
      <p className="mt-3 text-sm text-muted-foreground">¿A dónde querés que lleve este QR?</p>
      <form onSubmit={(e) => void activar(e)} className="mt-6 text-left">
        <div className="grid gap-2" role="group" aria-label="Tipo de destino">
          {OPCIONES.map(({ id, texto, Icono }) => (
            <Button
              key={id}
              type="button"
              variant={opcion === id ? "secondary" : "outline"}
              aria-pressed={opcion === id}
              className="h-12 justify-start"
              onClick={() => setOpcion(id)}
            >
              <Icono />
              {texto}
            </Button>
          ))}
        </div>
        {opcion === "local" ? (
          <label className="mt-5 block">
            <span className="field-label">Tu local</span>
            <select className="field-input" value={localId} onChange={(e) => setLocalId(e.target.value)}>
              <option value="">{locales.isPending ? "Cargando locales..." : "Elegí un local"}</option>
              {(locales.data ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nombre}
                </option>
              ))}
            </select>
            {locales.isError && <span className="mt-2 block text-[11px] text-destructive">{locales.error.message}</span>}
          </label>
        ) : (
          <label className="mt-5 block">
            <span className="field-label">{opcion === "resena" ? "Enlace para dejar reseña" : "Enlace de destino"}</span>
            <input
              className="field-input"
              inputMode="url"
              autoCapitalize="none"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={opcion === "resena" ? "g.page/r/.../review" : "instagram.com/tunegocio"}
            />
          </label>
        )}
        <label className="mt-4 block">
          <span className="field-label">Código de activación</span>
          <input className="field-input uppercase" autoComplete="off" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
        </label>
        {error && (
          <p role="alert" className="mt-4 text-xs text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="mt-6 h-11 w-full" disabled={busy || falta}>
          {busy ? <Busy>Activando...</Busy> : "Activar placa"}
        </Button>
      </form>
      <a
        href={soporteLink(`Hola, necesito ayuda para activar la placa ${slug}.`)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-5 inline-flex items-center gap-2 text-xs text-muted-foreground"
      >
        <MessageCircle className="size-4" />
        Pedir ayuda por WhatsApp
      </a>
    </Centered>
  );
}

function ActivarPlaca({ slug }: { slug: string }) {
  const client = useQueryClient();
  const [modo, setModo] = useState<"local" | "url">("url");
  const [localId, setLocalId] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listo, setListo] = useState("");
  const locales = useQuery({ queryKey: ["locales"], queryFn: listLocales });
  const activos = (locales.data ?? []).filter((l) => l.activo);

  const activar = async () => {
    setError("");
    setBusy(true);
    try {
      await activarQR(slug, modo === "url" ? { tipo: "url", url } : { tipo: "local", localId });
      await Promise.all([
        client.invalidateQueries({ queryKey: ["qrs"] }),
        client.invalidateQueries({ queryKey: ["qr-resolve", slug] }),
      ]);
      setListo(modo === "url" ? url.trim() : (activos.find((l) => l.id === localId)?.nombre ?? "el local"));
      toast.success("¡Placa activada!");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos activar el QR.");
    } finally {
      setBusy(false);
    }
  };

  if (listo)
    return (
      <Centered>
        <div className="mx-auto mb-5 grid size-12 place-items-center rounded-full bg-primary text-primary-foreground">
          <Check />
        </div>
        <h1 className="text-2xl font-semibold">¡Placa activada!</h1>
        <p className="mx-auto mt-4 max-w-sm break-all text-sm text-muted-foreground">
          {slug} ahora lleva a: {listo}
        </p>
        <Button className="mt-7" onClick={() => window.location.reload()}>
          Probar ahora
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-3"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await reiniciarQR(slug);
              window.location.reload();
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "No pudimos deshacerlo.");
              setBusy(false);
            }
          }}
        >
          {busy ? <Busy /> : "Fue una prueba: dejarla sin activar"}
        </Button>
        <p className="mt-4 text-[11px] text-muted-foreground">Más adelante podés cambiar el destino desde QR dinámicos.</p>
      </Centered>
    );

  return (
    <Centered>
      <p className="eyebrow mb-3">Placa sin activar</p>
      <h1 className="text-2xl font-semibold">Activar {slug}</h1>
      <p className="mx-auto mt-3 max-w-sm text-sm text-muted-foreground">Elegí a dónde lleva esta placa. Solo vos ves esta pantalla.</p>
      <div className="mt-6 grid grid-cols-2 gap-2" role="group" aria-label="Tipo de destino">
        <Button type="button" variant={modo === "url" ? "secondary" : "outline"} aria-pressed={modo === "url"} onClick={() => setModo("url")}>
          <Link2 />
          Link personalizado
        </Button>
        <Button type="button" variant={modo === "local" ? "secondary" : "outline"} aria-pressed={modo === "local"} onClick={() => setModo("local")}>
          <Store />
          Mini página
        </Button>
      </div>
      <div className="mt-5 text-left">
        {modo === "url" ? (
          <label className="block">
            <span className="field-label">Enlace de destino</span>
            <input
              type="url"
              inputMode="url"
              className="field-input"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://g.page/r/.../review"
            />
            <span className="mt-2 block text-[11px] text-muted-foreground">
              Para placas de reseñas, pegá el enlace de reseñas de Google del local.
            </span>
          </label>
        ) : (
          <label className="block">
            <span className="field-label">Mini página</span>
            <select className="field-input" value={localId} onChange={(e) => setLocalId(e.target.value)}>
              <option value="">{locales.isPending ? "Cargando locales..." : "Elegí un local"}</option>
              {activos.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nombre}
                </option>
              ))}
            </select>
            {locales.isError && <span className="mt-2 block text-[11px] text-destructive">No pudimos cargar tus locales.</span>}
          </label>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-4 text-xs text-destructive">
          {error}
        </p>
      )}
      <Button className="mt-6 h-11 w-full" disabled={busy || (modo === "url" ? !url.trim() : !localId)} onClick={() => void activar()}>
        {busy ? <Busy>Activando...</Busy> : "Activar"}
      </Button>
    </Centered>
  );
}
