import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, ArrowRight, Mail, LockKeyhole, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Brand, Busy } from "@/components/common";
import { signIn } from "@/lib/api";
import { pageHead } from "@/lib/meta";
export const Route = createFileRoute("/login")({
  head: () => pageHead("Iniciar sesión", "Ingresá a tu espacio de Digital Business X."),
  component: Login,
});
function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const client = useQueryClient();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const user = await signIn(email, password);
      client.setQueryData(["session"], user);
      await navigate({ to: "/admin" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos iniciar sesión. Volvé a intentar.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden">
      <header className="relative z-10 flex items-center justify-between gap-3 border-b px-6 py-5 sm:px-10">
        <Brand large />
        <span className="hidden text-xs text-muted-foreground sm:inline">
          Tu mundo digital, a un toque.
        </span>
      </header>
      <div className="relative flex flex-1 items-center justify-center px-6 py-14">
        <div className="login-orbit" />
        <form
          onSubmit={submit}
          className="relative z-10 w-full max-w-[360px] bg-background py-6 fade-in"
        >
          <p className="eyebrow mb-4">Tu espacio de conexiones</p>
          <h1 className="text-[34px] font-semibold leading-tight">
            Qué bueno verte
            <br />
            de nuevo.
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">Ingresá para seguir conectando.</p>
          <div className="mt-9 space-y-5">
            <label className="block">
              <span className="field-label">Email</span>
              <div className="relative">
                <Mail className="absolute left-3 top-3 size-4 text-muted-foreground" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="field-input pl-10"
                  placeholder="tu@email.com"
                />
              </div>
            </label>
            <label className="block">
              <span className="field-label">Contraseña</span>
              <div className="relative">
                <LockKeyhole className="absolute left-3 top-3 size-4 text-muted-foreground" />
                <input
                  type={show ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field-input pl-10 pr-11"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-0.5"
                  onClick={() => setShow(!show)}
                  aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
                >
                  {show ? <EyeOff /> : <Eye />}
                </Button>
              </div>
            </label>
          </div>
          {error && (
            <p role="alert" className="mt-4 text-xs text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="mt-7 h-11 w-full justify-between" disabled={busy}>
            {busy ? (
              <Busy>Ingresando...</Busy>
            ) : (
              <>
                Iniciar sesión
                <ArrowRight />
              </>
            )}
          </Button>
          <p className="mt-6 text-[11px] text-muted-foreground">
            ¿Olvidaste tu contraseña?{" "}
            <Link to="/recuperar" className="underline underline-offset-4">
              Recuperala acá
            </Link>
          </p>
        </form>
      </div>
      <footer className="relative z-10 flex flex-wrap justify-between gap-3 px-6 py-6 text-[10px] text-muted-foreground sm:px-10">
        <span>© {new Date().getFullYear()} Digital Business X</span>
        <span className="flex items-center gap-1.5">
          Tecnología y soluciones digitales
          <ArrowUpRight className="size-3" />
        </span>
      </footer>
    </main>
  );
}
