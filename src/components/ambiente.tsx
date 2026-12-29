import { useEffect, useRef, type CSSProperties } from "react";

export const EFECTOS = [["caer", "Lluvia"], ["subir", "Globos que suben"], ["explosion", "Fuegos artificiales"], ["bailar", "Bailando"], ["brillar", "Destellos"]] as const;
export const CANTIDADES = [["suave", "Poquitos", 8], ["normal", "Normal", 16], ["fiesta", "¡Fiesta!", 30]] as const;

const quieto = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Decoración de temporada con emojis. No interfiere con los toques. */
export function Ambiente({ emojis, efecto = "caer", intensidad = "normal", toque = false }: { emojis: string[]; efecto?: string | undefined; intensidad?: string | undefined; toque?: boolean | undefined }) {
  const caja = useRef<HTMLDivElement>(null);
  const total = CANTIDADES.find((c) => c[0] === intensidad)?.[2] ?? 16;

  // Al tocar la página salen emojis desde el dedo.
  useEffect(() => {
    const pagina = caja.current?.parentElement;
    if (!toque || !pagina) return;
    const lanzar = (e: PointerEvent) => {
      const raiz = caja.current;
      if (!raiz || quieto() || raiz.childElementCount > 120) return;
      const r = raiz.getBoundingClientRect();
      for (let i = 0; i < 8; i++) {
        const s = document.createElement("b");
        s.textContent = emojis[i % emojis.length] ?? "✨";
        s.style.cssText = `position:absolute;left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;font-size:20px`;
        raiz.appendChild(s);
        const g = (Math.PI * 2 * i) / 8;
        const a = s.animate([{ transform: "translate(-50%,-50%) scale(.4)", opacity: 1 }, { transform: `translate(${Math.cos(g) * 80}px, ${Math.sin(g) * 80 + 30}px) scale(1.3) rotate(180deg)`, opacity: 0 }], { duration: 900, easing: "ease-out" });
        a.onfinish = () => s.remove();
      }
    };
    pagina.addEventListener("pointerdown", lanzar);
    return () => pagina.removeEventListener("pointerdown", lanzar);
  }, [toque, emojis]);

  return (
    <div ref={caja} className="ambiente" data-efecto={efecto} aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={`${efecto}-${i}`}
          style={{
            left: `${(i * 37 + 8) % 94}%`,
            fontSize: `${16 + ((i * 5) % 14)}px`,
            animationDelay: `${-((i * 1.7) % 11)}s`,
            animationDuration: `${efecto === "explosion" || efecto === "brillar" ? 2 + (i % 4) * 0.6 : efecto === "bailar" ? 3 + (i % 5) : 8 + ((i * 3) % 7)}s`,
            "--y": `${(i * 53 + 5) % 92}%`,
            "--drift": `${(i % 2 ? 1 : -1) * (12 + ((i * 7) % 28))}px`,
          } as CSSProperties}
        >
          {emojis[i % emojis.length] ?? "✨"}
        </span>
      ))}
    </div>
  );
}
