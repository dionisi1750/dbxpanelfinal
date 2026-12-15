import { useEffect, useRef, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { Button } from "./ui/button";

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DIAS_OCULTO = 14;
const clave = (slug: string) => `dbx_install_${slug}`;

/**
 * Aviso para guardar la mini página en la pantalla de inicio del celular.
 * - Android/Chrome: usa el instalador del navegador.
 * - iPhone y otros: muestra los pasos manuales.
 * Se muestra una sola vez cada 14 días, solo en celulares y nunca dentro de la vista previa.
 */
export function InstallBanner({ slug, nombre, logo, color }: { slug: string; nombre: string; logo: string; color: string }) {
  const [visible, setVisible] = useState(false);
  const [pasos, setPasos] = useState(false);
  const evento = useRef<InstallEvent | null>(null);
  const esIOS = typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const esMovil = typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  useEffect(() => {
    if (!slug || !esMovil || window.self !== window.top) return;
    const instalada = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (instalada) return;
    try {
      const guardado = Number(localStorage.getItem(clave(slug)) || 0);
      if (guardado && Date.now() - guardado < DIAS_OCULTO * 86400000) return;
    } catch { /* sin almacenamiento: igual mostramos el aviso */ }

    // Manifiesto propio de esta mini página: nombre, ícono e inicio en /slug.
    const origen = window.location.origin;
    const icono = /^https?:\/\//.test(logo) ? logo : `${origen}/favicon.png`;
    const manifiesto = {
      name: nombre, short_name: nombre.slice(0, 14), start_url: `${origen}/${slug}`, scope: `${origen}/`, display: "standalone",
      background_color: "#0a0a0a", theme_color: color || "#0a0a0a",
      icons: [{ src: icono, sizes: "192x192", type: "image/png", purpose: "any" }, { src: icono, sizes: "512x512", type: "image/png", purpose: "any" }],
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(manifiesto)], { type: "application/manifest+json" }));
    const link = document.createElement("link");
    link.rel = "manifest"; link.href = url; link.dataset["dbx"] = "1";
    document.head.querySelectorAll("link[rel='manifest']").forEach((l) => l.remove());
    document.head.appendChild(link);
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => undefined);

    const alEvento = (e: Event) => { e.preventDefault(); evento.current = e as InstallEvent; };
    window.addEventListener("beforeinstallprompt", alEvento);
    const timer = window.setTimeout(() => setVisible(true), 6000);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", alEvento);
      link.remove();
      URL.revokeObjectURL(url);
    };
  }, [slug, nombre, logo, color, esMovil]);

  const cerrar = () => {
    setVisible(false);
    try { localStorage.setItem(clave(slug), String(Date.now())); } catch { /* nada que hacer */ }
  };
  const guardar = async () => {
    const e = evento.current;
    if (e) {
      await e.prompt();
      const r = await e.userChoice;
      evento.current = null;
      if (r.outcome === "accepted") return cerrar();
    }
    setPasos(true);
  };

  if (!visible) return null;
  return (
    <div className="install-banner" role="dialog" aria-label="Guardar esta página en tu celular">
      <button type="button" className="install-close" aria-label="Cerrar" onClick={cerrar}><X /></button>
      <p className="text-sm font-semibold">¿Querés guardar {nombre} en tu celular?</p>
      <p className="mt-1 text-xs opacity-75">Así tenés a mano sus datos, horarios y contacto, como una app.</p>
      {pasos ? (
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-xs opacity-90">
          {esIOS ? (
            <>
              <li>Tocá el botón <Share className="inline size-3.5" /> <strong>Compartir</strong> de Safari.</li>
              <li>Elegí <strong>Agregar a inicio</strong>.</li>
              <li>Tocá <strong>Agregar</strong>.</li>
            </>
          ) : (
            <>
              <li>Abrí el menú del navegador (los tres puntitos ⋮).</li>
              <li>Elegí <strong>Agregar a la pantalla principal</strong> o <strong>Instalar app</strong>.</li>
              <li>Confirmá con <strong>Agregar</strong>.</li>
            </>
          )}
        </ol>
      ) : (
        <div className="mt-3 flex gap-2">
          <Button type="button" size="sm" className="install-primary" onClick={() => void guardar()}><Download />Guardar</Button>
          <Button type="button" size="sm" variant="ghost" onClick={cerrar}>Ahora no</Button>
        </div>
      )}
    </div>
  );
}
