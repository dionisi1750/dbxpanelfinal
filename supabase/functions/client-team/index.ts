// Edge Function: el titular de un local (cliente aprobado) suma o quita colaboradores.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_COLABORADORES = 5;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !service) return json({ error: "Falta la configuración del servidor." }, 500);
    const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });

    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: caller, error: callerError } = await admin.auth.getUser(token);
    if (callerError || !caller.user) return json({ error: "Iniciá sesión para continuar." }, 401);
    const callerId = caller.user.id;
    const callerEmail = caller.user.email ?? "";

    const body = await req.json().catch(() => ({}));
    const localId = String(body.localId ?? "");
    if (!UUID.test(localId)) return json({ error: "Local no válido." }, 400);

    // Solo el titular aprobado de ese local, o un admin
    const { data: roleRow } = await admin.from("user_roles").select("role").eq("user_id", callerId).maybeSingle();
    const isAdmin = roleRow?.role === "admin";
    if (!isAdmin) {
      const { data: mine } = await admin
        .from("local_accesos")
        .select("id")
        .eq("local_id", localId)
        .eq("user_id", callerId)
        .eq("rol", "principal")
        .eq("estado", "aprobado")
        .maybeSingle();
      if (!mine) return json({ error: "Solo el titular del local puede gestionar personas." }, 403);
    }
    const { data: local } = await admin.from("locales").select("nombre").eq("id", localId).maybeSingle();
    if (!local) return json({ error: "Este local no existe." }, 404);
    const audit = (accion: string, detalle: Record<string, unknown>) =>
      admin.from("auditoria").insert({
        user_id: callerId,
        email: callerEmail,
        local_id: localId,
        local_nombre: local.nombre,
        accion,
        detalle,
      });

    if (body.action === "invite") {
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!EMAIL.test(email)) return json({ error: "Ingresá un email válido." }, 400);
      const { count } = await admin
        .from("local_accesos")
        .select("id", { count: "exact", head: true })
        .eq("local_id", localId)
        .eq("rol", "colaborador")
        .neq("estado", "rechazado");
      if ((count ?? 0) >= MAX_COLABORADORES)
        return json({ error: `Podés sumar hasta ${MAX_COLABORADORES} personas.` }, 400);
      const redirectTo =
        typeof body.redirectTo === "string" && /^https?:\/\//.test(body.redirectTo) ? body.redirectTo : undefined;
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo });
      if (error || !data.user) {
        if (/already|registered|exists/i.test(error?.message ?? ""))
          return json({ error: "Ese email ya tiene una cuenta. Pedile a la persona que use otro email." }, 409);
        return json({ error: "No pudimos enviar la invitación. Probá de nuevo en unos minutos." }, 400);
      }
      await admin.from("user_roles").upsert({ user_id: data.user.id, role: "cliente" }, { onConflict: "user_id" });
      const { error: accessError } = await admin.from("local_accesos").insert({
        local_id: localId,
        user_id: data.user.id,
        email,
        rol: "colaborador",
        estado: "aprobado",
        resuelto_at: new Date().toISOString(),
        resuelto_por: callerId,
      });
      if (accessError) {
        await admin.auth.admin.deleteUser(data.user.id);
        return json({ error: "No pudimos registrar a la persona. Volvé a intentar." }, 500);
      }
      await audit("colaborador_invitado", { email });
      return json({ ok: true });
    }

    if (body.action === "remove") {
      const accesoId = String(body.accesoId ?? "");
      if (!UUID.test(accesoId)) return json({ error: "Acceso no válido." }, 400);
      const { data: target } = await admin
        .from("local_accesos")
        .select("id, user_id, email, rol")
        .eq("id", accesoId)
        .eq("local_id", localId)
        .maybeSingle();
      if (!target) return json({ error: "No encontramos a esa persona." }, 404);
      if (target.rol !== "colaborador") return json({ error: "No se puede quitar al titular." }, 400);
      await admin.from("local_accesos").delete().eq("id", accesoId);
      const { count } = await admin
        .from("local_accesos")
        .select("id", { count: "exact", head: true })
        .eq("user_id", target.user_id);
      if ((count ?? 0) === 0) await admin.auth.admin.deleteUser(target.user_id);
      await audit("colaborador_quitado", { email: target.email });
      return json({ ok: true });
    }

    return json({ error: "Acción no válida." }, 400);
  } catch (_e) {
    return json({ error: "Error inesperado del servidor." }, 500);
  }
});
