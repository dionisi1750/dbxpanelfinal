import type { CSSProperties } from "react";

/** Decoración de temporada: emojis que caen suavemente. No interfiere con los toques. */
export function Ambiente({ emojis }: { emojis: string[] }) {
  const items = Array.from({ length: 14 }, (_, i) => ({
    emoji: emojis[i % emojis.length] ?? "✨",
    left: (i * 37 + 8) % 96,
    delay: -((i * 1.7) % 14),
    duration: 11 + ((i * 3) % 7),
    size: 14 + ((i * 5) % 12),
    drift: ((i % 2 ? 1 : -1) * (12 + ((i * 7) % 28))),
  }));
  return (
    <div className="ambiente" aria-hidden="true">
      {items.map((item, i) => (
        <span
          key={i}
          style={
            {
              left: `${item.left}%`,
              fontSize: `${item.size}px`,
              animationDelay: `${item.delay}s`,
              animationDuration: `${item.duration}s`,
              "--drift": `${item.drift}px`,
            } as CSSProperties
          }
        >
          {item.emoji}
        </span>
      ))}
    </div>
  );
}
