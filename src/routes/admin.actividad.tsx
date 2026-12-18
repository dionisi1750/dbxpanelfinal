import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ErrorState, Loading } from "@/components/common";
import { getSession, limpiarAuditoria, listAuditoria } from "@/lib/api";
import { pageHead } from "@/lib/meta";
import type { Auditoria } from "@/lib/types";

export const Route = createFileRoute("/admin/actividad")({
  head: () => pageHead("Actividad", "Historial de cambios de los paneles de clientes."),
  component: Actividad,
});

const acciones: Record<string, string> = {
  cliente_edita: "Editó su página",
  acceso_solicitado: "Solicitó acceso al panel",
  acceso_aprobado: "Acceso aprobado",
  acceso_rechazado: "Acceso rechazado",
  acceso_suspendido: "Acceso pausado",
  acceso_pendiente: "Acceso vuelto a pendiente",
  acceso_eliminado: "Acceso eliminado",
  colaborador_invitado: "Invitó a un colaborador",
  colaborador_quitado: "Quitó a un colaborador",
};
const campos: Record<string, string> = {
  nombre: "Nombre", review_url: "Enlace de reseñas", place_id: "Place ID", whatsapp: "WhatsApp", whatsapp_msg: "Mensaje de WhatsApp",
  instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", web: "Sitio web", telefono: "Teléfono", maps_url: "Ubicación",
  horarios: "Horarios", mensaje_bienvenida: "Mensaje de bienvenida", botones_extra: "Botones extra", galeria_fotos: "Galería de fotos",
  video_url: "Video", carta_url: "Carta", faq: "Preguntas frecuentes", promo: "Novedades", horarios_semana: "Horarios por día", ambientacion: "Ambientación",
};
const fecha = (iso: string) => new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "medium" });
const corto = (v: unknown) => {
  const s = typeof v === "string" ? v : JSON.stringify(v);
  const t = s === undefined || s === "" || s === "null" ? "(vacío)" : s;
  return t.length > 90 ? `${t.slice(0, 90)}…` : t;
};

function Detalle({ item }: { item: Auditoria }) {
  const cambios = item.detalle["cambios"];
  if (cambios && typeof cambios === "object") {
    return (
      <ul className="mt-2 space-y-1 text-[11px] text-muted-foreground">
        {Object.entries(cambios as Record<string, { antes?: unknown; despues?: unknown }>).map(([k, c]) => (
          <li key={k} className="break-all">
            <strong className="font-medium text-foreground">{campos[k] ?? k}:</strong> {corto(c.antes)} → {corto(c.despues)}
          </li>
        ))}
      </ul>
    );
  }
  const extra = Object.entries(item.detalle).filter(([, v]) => v !== null && v !== "");
  return extra.length ? <p className="mt-2 break-all text-[11px] text-muted-foreground">{extra.map(([k, v]) => `${k}: ${corto(v)}`).join(" · ")}</p> : null;
}

function Actividad() {
  const session = useQuery({ queryKey: ["session"], queryFn: getSession });
  const query = useQuery({ queryKey: ["auditoria"], queryFn: () => listAuditoria(), enabled: session.data?.role === "admin" });
  const [filtro, setFiltro] = useState("");
  if (session.isPending) return <Loading />;
  if (session.data?.role !== "admin") return <ErrorState message="Solo un administrador puede ver esta sección." />;
  const locales = [...new Set((query.data ?? []).map((a) => a.local_nombre).filter(Boolean))].sort();
  const items = (query.data ?? []).filter((a) => !filtro || a.local_nombre === filtro);
  return (
    <>
      <p className="eyebrow mb-3">Registro de cambios</p>
      <h1 className="text-[30px] font-semibold leading-tight">Actividad</h1>
      <p className="mt-2 max-w-xl text-[13px] text-muted-foreground">
        Qué modificó cada cliente en su panel y cuándo. Sirve para resolver errores: se guardan los campos cambiados, no contraseñas ni datos de acceso.
      </p>
      <div className="mt-6 flex max-w-xl flex-wrap items-center gap-3">
        <select className="field-input" aria-label="Filtrar por local" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
          <option value="">Todos los locales</option>
          {locales.map((l) => <option key={l}>{l}</option>)}
        </select>
        <button type="button" className="rounded-md border px-3 py-2 text-xs" disabled={!items.length} onClick={() => {
          if (window.confirm(`¿Borrar ${filtro ? `el historial de ${filtro}` : "TODO el historial"}? No se puede deshacer.`))
            void limpiarAuditoria(filtro || undefined).then(() => { setFiltro(""); void query.refetch(); }).catch((e: Error) => window.alert(e.message));
        }}>{filtro ? "Limpiar este local" : "Limpiar todo"}</button>
      </div>
      <div className="mt-6">
        {query.isPending ? (
          <Loading />
        ) : query.isError ? (
          <ErrorState message={query.error.message} retry={() => void query.refetch()} />
        ) : items.length === 0 ? (
          <p className="rounded-lg border border-dashed py-14 text-center text-xs text-muted-foreground">Todavía no hay actividad registrada.</p>
        ) : (
          <ul className="space-y-3">
            {items.map((a) => (
              <li key={a.id} className="rounded-lg border p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-medium">
                    {acciones[a.accion] ?? a.accion}
                    {a.local_nombre && <span className="font-normal text-muted-foreground"> · {a.local_nombre}</span>}
                  </p>
                  <span className="text-[10px] text-muted-foreground">{fecha(a.created_at)}</span>
                </div>
                <p className="mt-1 break-all text-[11px] text-muted-foreground">{a.email || "Sistema"}</p>
                <Detalle item={a} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
