// Edge Function: gestión del equipo (invitar y quitar acceso).
// Solo puede usarla un usuario con rol "admin". La service role key vive únicamente
// acá (variable de entorno que Supabase inyecta), nunca en el frontend.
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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !service) return json({ error: "Falta la configuración del servidor." }, 500);
    const admin = createClient(url, service, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 1) Quién llama
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: caller, error: callerError } = await admin.auth.getUser(token);
    if (callerError || !caller.user) return json({ error: "Iniciá sesión para continuar." }, 401);

    // 2) Tiene que ser admin
    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", caller.user.id)
      .maybeSingle();
    if (roleRow?.role !== "admin")
      return json({ error: "Solo un administrador puede gestionar el equipo." }, 403);

    const body = await req.json().catch(() => ({}));

    if (body.action === "invite") {
      const email = String(body.email ?? "").trim().toLowerCase();
      const role = body.role === "admin" ? "admin" : "editor";
      if (!EMAIL.test(email)) return json({ error: "Ingresá un email válido." }, 400);
      const redirectTo =
        typeof body.redirectTo === "string" && /^https?:\/\//.test(body.redirectTo)
          ? body.redirectTo
          : undefined;
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo });
      if (error || !data.user) {
        const message = error?.message ?? "";
        if (/already|registered|exists/i.test(message))
          return json({ error: "Esta persona ya pertenece al equipo." }, 409);
        return json({ error: "No pudimos enviar la invitación. Probá de nuevo en unos minutos." }, 400);
      }
      // El trigger crea el rol "editor"; si corresponde, lo subimos a admin.
      const { error: roleError } = await admin
        .from("user_roles")
        .upsert({ user_id: data.user.id, role }, { onConflict: "user_id" });
      if (roleError) return json({ error: "La invitación salió, pero no pudimos asignar el rol." }, 500);
      return json({
        id: data.user.id,
        email: data.user.email ?? email,
        role,
        created_at: data.user.created_at,
      });
    }

    if (body.action === "remove") {
      const userId = String(body.userId ?? "");
      if (!UUID.test(userId)) return json({ error: "Miembro no válido." }, 400);
      if (userId === caller.user.id)
        return json({ error: "No podés quitar tu propio acceso." }, 400);
      // Sus locales, QR y diseños pasan a la cuenta de quien lo quita (no se pierde nada).
      for (const table of ["locales", "qr_dinamicos", "plantillas_diseno"]) {
        const { error } = await admin
          .from(table)
          .update({ owner_id: caller.user.id })
          .eq("owner_id", userId);
        if (error) return json({ error: "No pudimos traspasar el contenido de esta persona." }, 500);
      }
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) return json({ error: "No pudimos quitar el acceso. Volvé a intentar." }, 500);
      return json({ ok: true });
    }

    return json({ error: "Acción no válida." }, 400);
  } catch (_e) {
    return json({ error: "Error inesperado del servidor." }, 500);
  }
});
