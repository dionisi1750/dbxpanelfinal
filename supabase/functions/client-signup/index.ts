// Edge Function pública: un cliente crea su acceso al panel /:slug/edit.
// La cuenta queda en estado "pendiente" hasta que el administrador la apruebe.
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
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !service) return json({ error: "Falta la configuración del servidor." }, 500);
    const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });

    const body = await req.json().catch(() => ({}));
    const slug = String(body.slug ?? "").trim().toLowerCase();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (!SLUG.test(slug)) return json({ error: "Enlace no válido." }, 400);
    if (!EMAIL.test(email)) return json({ error: "Ingresá un email válido." }, 400);
    if (password.length < 8 || password.length > 72)
      return json({ error: "La contraseña debe tener entre 8 y 72 caracteres." }, 400);

    const { data: local } = await admin
      .from("locales")
      .select("id, nombre")
      .eq("slug", slug)
      .eq("activo", true)
      .maybeSingle();
    if (!local) return json({ error: "Este local no existe." }, 404);

    const { data: taken } = await admin
      .from("local_accesos")
      .select("id")
      .eq("local_id", local.id)
      .eq("rol", "principal")
      .in("estado", ["pendiente", "aprobado", "suspendido"])
      .limit(1);
    if (taken && taken.length > 0)
      return json({ error: "Este local ya tiene un acceso creado. Iniciá sesión." }, 409);

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { rol: "cliente" },
    });
    if (createError || !created.user) {
      if (/already|registered|exists/i.test(createError?.message ?? ""))
        return json({ error: "Ese email ya tiene una cuenta. Usá otro email o escribinos por WhatsApp." }, 409);
      return json({ error: "No pudimos crear tu cuenta. Probá de nuevo en unos minutos." }, 400);
    }

    const { error: accessError } = await admin.from("local_accesos").insert({
      local_id: local.id,
      user_id: created.user.id,
      email,
      rol: "principal",
      estado: "pendiente",
    });
    if (accessError) {
      await admin.auth.admin.deleteUser(created.user.id);
      if (accessError.code === "23505")
        return json({ error: "Este local ya tiene un acceso creado. Iniciá sesión." }, 409);
      return json({ error: "No pudimos registrar tu solicitud. Probá de nuevo." }, 500);
    }

    await admin.from("auditoria").insert({
      user_id: created.user.id,
      email,
      local_id: local.id,
      local_nombre: local.nombre,
      accion: "acceso_solicitado",
      detalle: {},
    });
    return json({ ok: true });
  } catch (_e) {
    return json({ error: "Error inesperado del servidor." }, 500);
  }
});
