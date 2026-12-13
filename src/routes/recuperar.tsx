import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Brand, Busy } from "@/components/common";
import { sendPasswordReset } from "@/lib/api";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/recuperar")({
  head: () => pageHead("Recuperar contraseña", "Pedí un enlace para elegir una contraseña nueva."),
  component: Recover,
});

function Recover() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await sendPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos enviar el enlace.");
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
        <h1 className="text-[28px] font-semibold leading-tight">Recuperá tu acceso</h1>
        {sent ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Si ese email tiene una cuenta, te enviamos un enlace para elegir una contraseña nueva. Revisá también el
            correo no deseado.
          </p>
        ) : (
          <form onSubmit={submit}>
            <p className="mt-3 text-sm text-muted-foreground">Te enviamos un enlace por email.</p>
            <label className="mt-8 block">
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
            {error && (
              <p role="alert" className="mt-4 text-xs text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" className="mt-7 h-11 w-full" disabled={busy}>
              {busy ? <Busy>Enviando...</Busy> : "Enviar enlace"}
            </Button>
          </form>
        )}
        <p className="mt-6 text-[11px] text-muted-foreground">
          <Link to="/login" className="underline underline-offset-4">
            Volver a iniciar sesión
          </Link>
        </p>
      </div>
    </main>
  );
}
