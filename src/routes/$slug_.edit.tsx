import { useState, type FormEvent, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, LockKeyhole, Mail, MessageCircle, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Brand, Busy, ErrorState, Loading } from "@/components/common";
import { ClientPanel } from "@/components/client-panel";
import { editEstado, getSession, miAcceso, signIn, signOut, solicitarAccesoCliente } from "@/lib/api";
import { soporteLink } from "@/lib/whatsapp";

export const Route = createFileRoute("/$slug_/edit")({
  head: () => ({ meta: [{ title: "Panel de tu página · Digital Business X" }, { name: "robots", content: "noindex" }] }),
  component: EditPage,
});

function Frame({ children }: { children: ReactNode }) {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-6 py-14">
      <div className="login-orbit" />
      <div className="relative z-10 w-full max-w-[380px] bg-background py-6 fade-in">
        <div className="mb-8">
          <Brand large />
        </div>
        {children}
      </div>
    </main>
  );
}

function EditPage() {
  const { slug } = Route.useParams();
  const client = useQueryClient();
  const estado = useQuery({ queryKey: ["edit-estado", slug], queryFn: () => editEstado(slug) });
  const session = useQuery({ queryKey: ["session"], queryFn: getSession });
  const acceso = useQuery({
    queryKey: ["mi-acceso", slug, session.data?.id],
    queryFn: () => miAcceso(slug),
    enabled: Boolean(session.data),
  });
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["session"] }),
      client.invalidateQueries({ queryKey: ["edit-estado", slug] }),
      client.invalidateQueries({ queryKey: ["mi-acceso"] }),
    ]);
  };
  const logout = async () => {
    await signOut();
    client.clear();
    window.location.reload();
  };

  if (estado.isPending || session.isPending || (session.data && acceso.isPending)) return <Frame><Loading /></Frame>;
  if (estado.isError && !estado.data) return <Frame><ErrorState message={estado.error.message} retry={() => void estado.refetch()} /></Frame>;
  if (session.isError && !session.data) return <Frame><ErrorState message={session.error.message} retry={() => void session.refetch()} /></Frame>;
  if (acceso.isError && !acceso.data) return <Frame><ErrorState message={acceso.error.message} retry={() => void acceso.refetch()} /></Frame>;
  if (!estado.data.existe)
    return (
      <Frame>
        <h1 className="text-2xl font-semibold">Esta página no existe</h1>
        <p className="mt-3 text-sm text-muted-foreground">Revisá el enlace o escribinos y te ayudamos.</p>
        <Button asChild className="mt-6" variant="outline">
          <a href={soporteLink()} target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>
        </Button>
      </Frame>
    );

  const user = session.data;
  if (!user) {
    return estado.data.reclamado ? (
      <LoginForm nombre={estado.data.nombre} onDone={refresh} />
    ) : (
      <CreateForm slug={slug} nombre={estado.data.nombre} onDone={refresh} />
    );
  }
  if (user.role !== "cliente")
    return (
      <Frame>
        <h1 className="text-2xl font-semibold">Entraste como equipo DBX</h1>
        <p className="mt-3 text-sm text-muted-foreground">Esta pantalla es para clientes. Editá este local desde tu panel.</p>
        <Button asChild className="mt-6"><Link to="/admin">Ir al panel</Link></Button>
      </Frame>
    );
  const a = acceso.data;
  if (!a)
    return (
      <Frame>
        <h1 className="text-2xl font-semibold">Esta cuenta no tiene acceso acá</h1>
        <p className="mt-3 text-sm text-muted-foreground">Estás conectado como {user.email}. Ese email no pertenece a {estado.data.nombre}.</p>
        <Button className="mt-6" variant="outline" onClick={() => void logout()}>Salir y usar otra cuenta</Button>
      </Frame>
    );
  if (a.estado === "aprobado") return <ClientPanel acceso={a} user={user} />;

  const mensajes = {
    pendiente: { icon: Clock, titulo: "Tu solicitud está en revisión", texto: "Recibimos tu pedido. El panel de edición tiene un costo único (sin mensualidades) y lo habilitamos apenas se confirma. Escribinos y lo coordinamos." },
    rechazado: { icon: ShieldAlert, titulo: "No pudimos habilitar tu acceso", texto: "Escribinos por WhatsApp para revisar tu caso." },
    suspendido: { icon: ShieldAlert, titulo: "Tu acceso está en pausa", texto: "Escribinos por WhatsApp para reactivarlo." },
  } as const;
  const m = mensajes[a.estado === "aprobado" ? "pendiente" : a.estado];
  return (
    <Frame>
      <m.icon className="mb-4 size-7 text-muted-foreground" />
      <h1 className="text-2xl font-semibold">{m.titulo}</h1>
      <p className="mt-3 text-sm text-muted-foreground">{m.texto}</p>
      <p className="mt-3 text-xs text-muted-foreground">Cuenta: {user.email} · Local: {a.nombre}</p>
      <Button asChild className="mt-6">
        <a href={soporteLink(`Hola, pedí el acceso al panel de ${a.nombre} con el email ${user.email}.`)} target="_blank" rel="noopener noreferrer">
          <MessageCircle />
          Escribir por WhatsApp
        </a>
      </Button>
      <Button className="mt-3 block" variant="link" size="sm" onClick={() => void logout()}>Salir</Button>
    </Frame>
  );
}

function CreateForm({ slug, nombre, onDone }: { slug: string; nombre: string; onDone: () => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (password !== repeat) return setError("Las contraseñas no coinciden.");
    setBusy(true);
    try {
      await solicitarAccesoCliente(slug, email.trim(), password);
      await signIn(email.trim(), password);
      await onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos crear tu acceso.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Frame>
      <h1 className="text-[26px] font-semibold leading-tight">Creá tu acceso a {nombre}</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Este panel te permite editar tus datos, fotos y novedades cuando quieras. Es un servicio de pago único (sin mensualidades): primero revisamos tu solicitud y después lo habilitamos.
      </p>
      <p className="mt-3 text-xs text-muted-foreground">
        Importante: este acceso queda atado al email que uses ahora. Usá un email tuyo, al que tengas acceso siempre.
      </p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block">
          <span className="field-label">Email</span>
          <div className="relative">
            <Mail className="absolute left-3 top-3 size-4 text-muted-foreground" />
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field-input pl-10" />
          </div>
        </label>
        <label className="block">
          <span className="field-label">Contraseña (mínimo 8 caracteres)</span>
          <div className="relative">
            <LockKeyhole className="absolute left-3 top-3 size-4 text-muted-foreground" />
            <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="field-input pl-10" />
          </div>
        </label>
        <label className="block">
          <span className="field-label">Repetí la contraseña</span>
          <input type="password" required minLength={8} autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} className="field-input" />
        </label>
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        <Button type="submit" className="h-11 w-full" disabled={busy}>
          {busy ? <Busy>Enviando solicitud...</Busy> : "Solicitar mi acceso"}
        </Button>
      </form>
    </Frame>
  );
}

function LoginForm({ nombre, onDone }: { nombre: string; onDone: () => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await signIn(email.trim(), password);
      await onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos iniciar sesión.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Frame>
      <h1 className="text-[26px] font-semibold leading-tight">Panel de {nombre}</h1>
      <p className="mt-3 text-sm text-muted-foreground">Ingresá con el email con el que creaste tu acceso.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block">
          <span className="field-label">Email</span>
          <div className="relative">
            <Mail className="absolute left-3 top-3 size-4 text-muted-foreground" />
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field-input pl-10" />
          </div>
        </label>
        <label className="block">
          <span className="field-label">Contraseña</span>
          <div className="relative">
            <LockKeyhole className="absolute left-3 top-3 size-4 text-muted-foreground" />
            <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="field-input pl-10" />
          </div>
        </label>
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        <Button type="submit" className="h-11 w-full" disabled={busy}>
          {busy ? <Busy>Ingresando...</Busy> : "Ingresar"}
        </Button>
      </form>
      <p className="mt-6 text-[11px] text-muted-foreground">
        ¿Olvidaste tu contraseña? <Link to="/recuperar" className="underline underline-offset-4">Recuperala acá</Link>
      </p>
    </Frame>
  );
}
