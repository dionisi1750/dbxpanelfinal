import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { LockKeyhole } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Brand, Busy } from "@/components/common";
import { updatePassword, waitForAuthSession } from "@/lib/api";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/activar")({
  head: () => pageHead("Elegí tu contraseña", "Activá tu acceso a Digital Business X."),
  component: Activate,
});

function Activate() {
  const [state, setState] = useState<"checking" | "ready" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  useEffect(() => {
    let live = true;
    waitForAuthSession()
      .then((ok) => live && setState(ok ? "ready" : "invalid"))
      .catch(() => live && setState("invalid"));
    return () => {
      live = false;
    };
  }, []);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (password !== repeat) return setError("Las contraseñas no coinciden.");
    setBusy(true);
    try {
      await updatePassword(password);
      toast.success("Contraseña guardada");
      await navigate({ to: "/admin" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos guardar tu contraseña.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-6 py-14">
      <div className="login-orbit" />
      <div className="relative z-10 w-full max-w-[360px] bg-background py-6 fade-in">
        <div className="mb-8">
          <Brand large />
        </div>
        {state === "checking" && <p className="text-sm text-muted-foreground">Verificando tu enlace…</p>}
        {state === "invalid" && (
          <>
            <h1 className="text-2xl font-semibold">Este enlace venció</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Los enlaces de invitación se pueden usar una sola vez. Pedí uno nuevo desde “Olvidé mi contraseña”.
            </p>
            <Button asChild className="mt-6">
              <Link to="/recuperar">Pedir un enlace nuevo</Link>
            </Button>
          </>
        )}
        {state === "ready" && (
          <form onSubmit={submit}>
            <h1 className="text-[28px] font-semibold leading-tight">Elegí tu contraseña</h1>
            <p className="mt-3 text-sm text-muted-foreground">Mínimo 8 caracteres.</p>
            <div className="mt-8 space-y-5">
              <label className="block">
                <span className="field-label">Contraseña nueva</span>
                <div className="relative">
                  <LockKeyhole className="absolute left-3 top-3 size-4 text-muted-foreground" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="field-input pl-10"
                  />
                </div>
              </label>
              <label className="block">
                <span className="field-label">Repetí la contraseña</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value)}
                  className="field-input"
                />
              </label>
            </div>
            {error && (
              <p role="alert" className="mt-4 text-xs text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" className="mt-7 h-11 w-full" disabled={busy}>
              {busy ? <Busy>Guardando...</Busy> : "Guardar y entrar"}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
