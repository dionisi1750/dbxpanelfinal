import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { UserPlus, Users, ShieldCheck, Pencil, Trash2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Loading, ErrorState, Busy, Footer } from "@/components/common";
import { getSession, listTeam, inviteMember, removeMember } from "@/lib/api";
import { pageHead } from "@/lib/meta";
import type { Miembro, Role } from "@/lib/types";
export const Route = createFileRoute("/admin/equipo")({
  head: () => pageHead("Equipo", "Gestioná los accesos y roles de tu equipo de trabajo."),
  component: Team,
});
function Team() {
  const client = useQueryClient();
  const user = useQuery({ queryKey: ["session"], queryFn: getSession });
  const team = useQuery({
    queryKey: ["team"],
    queryFn: listTeam,
    enabled: user.data?.role === "admin",
  });
  const [invite, setInvite] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("editor");
  const [remove, setRemove] = useState<Miembro | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sendInvite = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await inviteMember(email, role);
      await client.invalidateQueries({ queryKey: ["team"] });
      setInvite(false);
      setEmail("");
      toast.success("Invitación enviada");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos agregar a esta persona.");
    } finally {
      setBusy(false);
    }
  };
  const confirmRemove = async () => {
    if (!remove) return;
    setBusy(true);
    try {
      await removeMember(remove.id);
      await client.invalidateQueries({ queryKey: ["team"] });
      setRemove(null);
      toast.success("Acceso quitado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos quitar el acceso.");
    } finally {
      setBusy(false);
    }
  };
  const currentUser = user.data;
  if (user.isPending) return <Loading />;
  if (!currentUser || currentUser.role !== "admin")
    return <ErrorState message="Solo los administradores pueden gestionar el equipo." />;
  if (team.isPending) return <Loading />;
  if (team.isError)
    return <ErrorState message={team.error.message} retry={() => void team.refetch()} />;
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
        <div className="min-w-0">
          <p className="eyebrow mb-3">Mejor, en equipo</p>
          <h1 className="text-[30px] font-semibold">Tu equipo</h1>
          <p className="mt-2 text-[13px] text-muted-foreground">
            Las personas detrás de cada conexión.
          </p>
        </div>
        <Button
          className="h-11"
          onClick={() => {
            setError("");
            setInvite(true);
          }}
        >
          <UserPlus />
          <span className="hidden sm:inline">Invitar miembro</span>
        </Button>
      </div>
      <div className="mt-8 flex items-center gap-3 border-y py-5">
        <Users className="size-5 text-muted-foreground" />
        <span className="font-display text-lg">{team.data.length} miembros</span>
        <span className="ml-auto text-xs text-muted-foreground">Digital Business X</span>
      </div>
      <div className="mt-6">
        <div className="hidden grid-cols-[minmax(0,1fr)_180px_160px_40px] gap-4 border-b pb-3 text-[10px] uppercase text-muted-foreground sm:grid">
          <span>Miembro</span>
          <span>Rol</span>
          <span>Fecha de incorporación</span>
          <span />
        </div>
        {team.data.length ? (
          team.data.map((member) => (
            <div
              key={member.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b py-6 sm:grid-cols-[minmax(0,1fr)_180px_160px_40px]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-full border bg-secondary font-display text-sm uppercase">
                  {member.email.slice(0, 2)}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{member.email}</p>
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    {member.id === currentUser.id
                      ? "Vos"
                      : member.role === "admin"
                        ? "Administrador"
                        : "Editor"}
                  </p>
                </div>
              </div>
              <span className="hidden w-fit items-center gap-2 rounded border bg-surface px-2 py-1 text-[11px] sm:flex">
                {member.role === "admin" ? (
                  <ShieldCheck className="size-3" />
                ) : (
                  <Pencil className="size-3" />
                )}
                {member.role === "admin" ? "Administrador" : "Editor"}
              </span>
              <span className="hidden text-xs text-muted-foreground sm:block">
                {new Date(member.created_at).toLocaleDateString("es-AR")}
              </span>
              <Button
                variant="ghost"
                size="icon"
                disabled={member.id === currentUser.id}
                onClick={() => setRemove(member)}
                aria-label={`Quitar acceso de ${member.email}`}
                title={
                  member.id === currentUser.id
                    ? "No podés quitar tu propio acceso"
                    : "Quitar acceso"
                }
              >
                <Trash2 className="size-4 text-muted-foreground" />
              </Button>
            </div>
          ))
        ) : (
          <div className="py-16 text-center">
            <Users className="mx-auto mb-5 size-8 text-muted-foreground" />
            <h2 className="text-xl">Tu equipo empieza acá</h2>
            <Button className="mt-5" onClick={() => setInvite(true)}>
              <UserPlus />
              Invitar miembro
            </Button>
          </div>
        )}
      </div>
      <Footer />
      <Dialog
        open={invite}
        onOpenChange={(v) => {
          if (!busy) setInvite(v);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sumá una nueva conexión</DialogTitle>
            <DialogDescription>
              Enviaremos una invitación por email para que elija su contraseña.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={sendInvite} className="space-y-5">
            <label className="block">
              <span className="field-label">Email</span>
              <input
                required
                type="email"
                autoFocus
                className="field-input"
                placeholder="persona@empresa.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="field-label">Rol</span>
              <select
                className="field-input"
                value={role}
                onChange={(e) => setRole(e.target.value === "admin" ? "admin" : "editor")}
              >
                <option value="editor">Editor</option>
                <option value="admin">Administrador</option>
              </select>
            </label>
            <p className="text-xs text-muted-foreground">
              {role === "admin"
                ? "Puede gestionar locales y miembros del equipo."
                : "Puede crear y editar locales. No puede gestionar el equipo."}
            </p>
            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setInvite(false)}
              >
                Cancelar
              </Button>
              <Button disabled={busy} type="submit">
                {busy ? <Busy /> : <UserPlus />}Invitar miembro
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(remove)}
        onOpenChange={(v) => {
          if (!v && !busy) setRemove(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Quitar acceso?</DialogTitle>
            <DialogDescription>
              {remove?.email} dejará de pertenecer al equipo. Podés volver a invitar a esta persona
              más adelante.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setRemove(null)}>
              Cancelar
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => void confirmRemove()}>
              {busy ? <Busy /> : <Trash2 />}Quitar acceso
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
