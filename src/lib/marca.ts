import { useEffect } from "react";
import type { LocalInput } from "./types";
/** Título de pestaña y favicon propios de cada local (sin marca ajena). */
export function useMarca(local?: LocalInput | null) {
  const titulo = local?.config_visual.marca?.titulo?.trim() || local?.nombre;
  const icono = local?.config_visual.marca?.favicon || local?.logo_url;
  useEffect(() => {
    if (!titulo) return;
    const antes = document.title;
    const link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    const iconoAntes = link?.getAttribute("href") ?? "/favicon.png";
    document.title = titulo;
    if (link && icono) { link.removeAttribute("type"); link.href = icono; }
    return () => { document.title = antes; if (link) link.href = iconoAntes; };
  }, [titulo, icono]);
}
