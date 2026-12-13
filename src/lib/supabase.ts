import { createClient } from "@supabase/supabase-js";

const url = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
const key = import.meta.env["VITE_SUPABASE_ANON_KEY"] as string | undefined;

export const supabaseConfigured = Boolean(url && key);

// Solo se usa la clave pública (anon/publishable). La seguridad real la dan las políticas RLS.
export const supabase = createClient(url ?? "http://localhost:54321", key ?? "sin-configurar", {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export function ensureSupabase() {
  if (!supabaseConfigured)
    throw new Error(
      "Falta conectar Supabase: definí VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY y volvé a compilar.",
    );
}
