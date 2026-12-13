import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Eraser, Hand, Wand2, Undo2, RotateCcw, Crosshair, Sparkles } from "lucide-react";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Busy } from "./common";
import { Field, Range } from "./studio/fields";

type Tool = "mover" | "varita" | "borrador";
type Aspect = "1:1" | "2:1" | "3:1" | "auto";

const VIEW_W = 960;
const VIEW_H = 600;
const MAX_WORK = 1200;
const MAX_UNDO = 6;
const RATIOS: Record<Exclude<Aspect, "auto">, number> = { "1:1": 1, "2:1": 2, "3:1": 3 };

function frameRect(aspect: Aspect) {
  if (aspect === "auto") return { x: 0, y: 0, w: VIEW_W, h: VIEW_H };
  const ratio = RATIOS[aspect];
  const w = Math.min(VIEW_W * 0.84, VIEW_H * 0.84 * ratio);
  const h = w / ratio;
  return { x: (VIEW_W - w) / 2, y: (VIEW_H - h) / 2, w, h };
}

/** Borra por contigüidad todos los píxeles parecidos al que se tocó (quitar fondo) */
function floodErase(ctx: CanvasRenderingContext2D, w: number, h: number, sx: number, sy: number, tolerance: number) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const at = (i: number) => d[i] ?? 0;
  const start = (sy * w + sx) * 4;
  if (at(start + 3) === 0) return false;
  const r0 = at(start);
  const g0 = at(start + 1);
  const b0 = at(start + 2);
  const limit = tolerance * 4.41;
  const visited = new Uint8Array(w * h);
  const stack = [sy * w + sx];
  visited[sy * w + sx] = 1;
  const similar = (p: number) => {
    const i = p * 4;
    if (at(i + 3) === 0) return false;
    return Math.hypot(at(i) - r0, at(i + 1) - g0, at(i + 2) - b0) <= limit;
  };
  while (stack.length) {
    const p = stack.pop() as number;
    d[p * 4 + 3] = 0;
    const x = p % w;
    const y = (p - x) / w;
    const next = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
    for (const n of next) {
      if (n < 0 || visited[n]) continue;
      visited[n] = 1;
      if (similar(n)) stack.push(n);
    }
  }
  ctx.putImageData(img, 0, 0);
  return true;
}

function contentBounds(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const d = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if ((d[(y * w + x) * 4 + 3] ?? 0) > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
  if (maxX < 0) return { x: 0, y: 0, w, h };
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

export function LogoEditor({
  source,
  onClose,
  onSave,
}: {
  source: File | string | null;
  onClose: () => void;
  onSave: (file: File) => void | Promise<void>;
}) {
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const work = useRef<HTMLCanvasElement | null>(null);
  const pan = useRef({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const undo = useRef<ImageData[]>([]);
  const [tool, setTool] = useState<Tool>("mover");
  const [aspect, setAspect] = useState<Aspect>("1:1");
  const [zoom, setZoom] = useState(1);
  const [tolerance, setTolerance] = useState(28);
  const [brush, setBrush] = useState(26);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [undoCount, setUndoCount] = useState(0);
  const live = useRef({ aspect, zoom, brush, tool, tolerance });
  live.current = { aspect, zoom, brush, tool, tolerance };

  const geometry = useCallback(() => {
    const w = work.current;
    const { aspect: a, zoom: z } = live.current;
    if (!w) return null;
    const frame = frameRect(a);
    const fit = a === "auto" ? Math.min((VIEW_W * 0.9) / w.width, (VIEW_H * 0.9) / w.height) : Math.min(frame.w / w.width, frame.h / w.height);
    const scale = fit * z;
    return { frame, scale, cx: VIEW_W / 2 + pan.current.x, cy: VIEW_H / 2 + pan.current.y, w };
  }, []);

  const draw = useCallback(() => {
    const ctx = canvasEl?.getContext("2d");
    const g = geometry();
    if (!canvasEl || !ctx || !g) return;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.translate(g.cx, g.cy);
    ctx.scale(g.scale, g.scale);
    ctx.drawImage(g.w, -g.w.width / 2, -g.w.height / 2);
    ctx.restore();
    if (live.current.aspect !== "auto") {
      const f = g.frame;
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.beginPath();
      ctx.rect(0, 0, VIEW_W, VIEW_H);
      ctx.rect(f.x, f.y, f.w, f.h);
      ctx.fill("evenodd");
      ctx.strokeStyle = "#ffffff";
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.strokeRect(f.x, f.y, f.w, f.h);
      ctx.restore();
    }
  }, [canvasEl, geometry]);

  // Cargar la imagen al abrir
  useEffect(() => {
    if (!source || !canvasEl) return;
    let cancelled = false;
    setLoaded(false);
    setError("");
    const url = typeof source === "string" ? source : URL.createObjectURL(source);
    const img = new Image();
    if (typeof source === "string") img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      const k = Math.min(1, MAX_WORK / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
      work.current = c;
      pan.current = { x: 0, y: 0 };
      undo.current = [];
      setUndoCount(0);
      setZoom(1);
      setAspect(img.width / img.height > 1.3 ? "auto" : "1:1");
      setTool("mover");
      setLoaded(true);
    };
    img.onerror = () => !cancelled && setError("No pudimos abrir esa imagen. Probá con un PNG o JPG.");
    img.src = url;
    return () => {
      cancelled = true;
      if (typeof source !== "string") URL.revokeObjectURL(url);
    };
  }, [source, canvasEl]);

  useEffect(() => {
    if (loaded) draw();
  }, [loaded, aspect, zoom, draw]);

  // Zoom con la rueda del mouse (listener no pasivo para poder evitar el scroll de la página)
  useEffect(() => {
    if (!canvasEl) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvasEl.getBoundingClientRect();
      const k = VIEW_W / rect.width;
      const px = (e.clientX - rect.left) * k - VIEW_W / 2;
      const py = (e.clientY - rect.top) * k - VIEW_H / 2;
      const old = live.current.zoom;
      const next = Math.min(4, Math.max(0.2, Number((old * (e.deltaY < 0 ? 1.1 : 0.9)).toFixed(3))));
      const ratio = next / old;
      // El punto bajo el cursor se queda quieto mientras se acerca o se aleja
      pan.current = { x: px - (px - pan.current.x) * ratio, y: py - (py - pan.current.y) * ratio };
      live.current.zoom = next;
      setZoom(next);
    };
    canvasEl.addEventListener("wheel", onWheel, { passive: false });
    return () => canvasEl.removeEventListener("wheel", onWheel);
  }, [canvasEl]);

  const pointer = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const k = VIEW_W / rect.width;
    return { x: (e.clientX - rect.left) * k, y: (e.clientY - rect.top) * k };
  };
  const toWork = (p: { x: number; y: number }) => {
    const g = geometry();
    if (!g) return null;
    return { x: (p.x - g.cx) / g.scale + g.w.width / 2, y: (p.y - g.cy) / g.scale + g.w.height / 2, scale: g.scale };
  };
  const snapshot = () => {
    const w = work.current;
    const ctx = w?.getContext("2d");
    if (!w || !ctx) return;
    undo.current.push(ctx.getImageData(0, 0, w.width, w.height));
    if (undo.current.length > MAX_UNDO) undo.current.shift();
    setUndoCount(undo.current.length);
  };
  const erase = (p: { x: number; y: number }) => {
    const w = work.current;
    const ctx = w?.getContext("2d");
    const pos = toWork(p);
    if (!ctx || !pos) return;
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, live.current.brush / pos.scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    draw();
  };

  const onDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!loaded) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = pointer(e);
    const t = live.current.tool;
    if (t === "mover") drag.current = p;
    if (t === "borrador") {
      snapshot();
      drag.current = p;
      erase(p);
    }
    if (t === "varita") {
      const pos = toWork(p);
      const w = work.current;
      const ctx = w?.getContext("2d");
      if (!pos || !w || !ctx) return;
      const sx = Math.floor(pos.x);
      const sy = Math.floor(pos.y);
      if (sx < 0 || sy < 0 || sx >= w.width || sy >= w.height) return;
      snapshot();
      if (!floodErase(ctx, w.width, w.height, sx, sy, live.current.tolerance)) {
        undo.current.pop();
        setUndoCount(undo.current.length);
      }
      draw();
    }
  };
  const onMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drag.current) return;
    const p = pointer(e);
    if (live.current.tool === "mover") {
      pan.current = { x: pan.current.x + (p.x - drag.current.x), y: pan.current.y + (p.y - drag.current.y) };
      drag.current = p;
      draw();
    } else if (live.current.tool === "borrador") {
      drag.current = p;
      erase(p);
    }
  };
  const onUp = () => {
    drag.current = null;
  };

  const undoLast = () => {
    const w = work.current;
    const last = undo.current.pop();
    if (!w || !last) return;
    w.getContext("2d")?.putImageData(last, 0, 0);
    setUndoCount(undo.current.length);
    draw();
  };
  const autoBackground = () => {
    const w = work.current;
    const ctx = w?.getContext("2d");
    if (!w || !ctx) return;
    snapshot();
    const corners: [number, number][] = [
      [0, 0],
      [w.width - 1, 0],
      [0, w.height - 1],
      [w.width - 1, w.height - 1],
    ];
    let any = false;
    for (const [x, y] of corners) any = floodErase(ctx, w.width, w.height, x, y, live.current.tolerance) || any;
    if (!any) {
      undo.current.pop();
      setUndoCount(undo.current.length);
    }
    draw();
  };
  const center = () => {
    pan.current = { x: 0, y: 0 };
    setZoom(1);
    draw();
  };

  const exportFile = async (): Promise<File> => {
    const w = work.current;
    const g = geometry();
    const ctx = w?.getContext("2d");
    if (!w || !g || !ctx) throw new Error("No hay imagen para guardar.");
    const out = document.createElement("canvas");
    const octx = out.getContext("2d");
    if (!octx) throw new Error("Tu navegador no pudo preparar la imagen.");
    if (aspect === "auto") {
      const b = contentBounds(ctx, w.width, w.height);
      const scale = Math.min(1, 1000 / Math.max(b.w, b.h));
      out.width = Math.max(1, Math.round(b.w * scale));
      out.height = Math.max(1, Math.round(b.h * scale));
      octx.drawImage(w, b.x, b.y, b.w, b.h, 0, 0, out.width, out.height);
    } else {
      const f = g.frame;
      out.width = 900;
      out.height = Math.max(1, Math.round((900 * f.h) / f.w));
      const sx = (f.x - g.cx) / g.scale + w.width / 2;
      const sy = (f.y - g.cy) / g.scale + w.height / 2;
      octx.drawImage(w, sx, sy, f.w / g.scale, f.h / g.scale, 0, 0, out.width, out.height);
    }
    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("No pudimos generar la imagen.");
    return new File([blob], "logo.png", { type: "image/png" });
  };

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      await onSave(await exportFile());
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos guardar el logo.");
    } finally {
      setSaving(false);
    }
  };

  const tools: { id: Tool; label: string; icon: typeof Hand }[] = [
    { id: "mover", label: "Mover", icon: Hand },
    { id: "varita", label: "Quitar fondo", icon: Wand2 },
    { id: "borrador", label: "Borrador", icon: Eraser },
  ];

  return (
    <Dialog open={source !== null} onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-w-2xl gap-0 p-0">
        <div className="logo-dialog">
        <DialogHeader>
          <DialogTitle>Ajustá tu logo</DialogTitle>
          <DialogDescription>
            Arrastralo para moverlo, rueda del mouse para acercar (hacia donde apuntás) y doble clic para centrar.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          {tools.map((t) => (
            <Button
              key={t.id}
              type="button"
              size="sm"
              variant={tool === t.id ? "secondary" : "outline"}
              aria-pressed={tool === t.id}
              onClick={() => setTool(t.id)}
            >
              <t.icon />
              {t.label}
            </Button>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={autoBackground} title="Borra el color de fondo desde las esquinas">
            <Sparkles />
            Fondo automático
          </Button>
          <div className="ml-auto flex items-center gap-1">
            <Button type="button" size="sm" variant="ghost" disabled={!undoCount} onClick={undoLast} title="Deshacer borrado">
              <Undo2 />
              Deshacer
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={center} title="Centrar y restablecer zoom">
              <Crosshair />
              Centrar
            </Button>
          </div>
        </div>
        <div className={`logo-stage tool-${tool === "mover" ? "move" : tool === "varita" ? "wand" : "brush"}`}>
          <canvas
            ref={setCanvasEl}
            width={VIEW_W}
            height={VIEW_H}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onDoubleClick={center}
          />
          {!loaded && !error && (
            <div className="absolute inset-0 grid place-items-center bg-background/70 text-xs text-muted-foreground">
              Cargando imagen...
            </div>
          )}
        </div>
        {tool === "varita" && (
          <Range label="Sensibilidad (cuántos tonos parecidos borra)" value={tolerance} min={2} max={80} onChange={setTolerance} />
        )}
        {tool === "borrador" && <Range label="Tamaño del borrador" value={brush} min={6} max={90} unit=" px" onChange={setBrush} />}
        {tool === "varita" && (
          <p className="text-[11px] text-muted-foreground">
            Tocá el color de fondo del logo y se borra solo esa zona. Si queda un borde, repetí o usá el borrador.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Formato">
            <select className="field-input" value={aspect} onChange={(e) => setAspect(e.target.value as Aspect)}>
              <option value="1:1">Cuadrado (1:1)</option>
              <option value="2:1">Horizontal (2:1)</option>
              <option value="3:1">Horizontal ancho (3:1)</option>
              <option value="auto">Ajustar justo al contenido</option>
            </select>
          </Field>
          <Range
            label="Zoom"
            value={Math.round(zoom * 100)}
            min={20}
            max={400}
            unit="%"
            onChange={(n) => setZoom(n / 100)}
          />
        </div>
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        <DialogFooter className="gap-2 sm:justify-between">
          <div className="flex gap-2">
            <Button type="button" variant="ghost" disabled={saving} onClick={onClose}>
              Cancelar
            </Button>
            {source instanceof File && (
              <Button type="button" variant="outline" disabled={saving} onClick={() => void Promise.resolve(onSave(source))}>
                <RotateCcw />
                Usar sin cambios
              </Button>
            )}
          </div>
          <Button type="button" disabled={!loaded || saving} onClick={() => void save()}>
            {saving ? <Busy>Guardando...</Busy> : "Guardar logo"}
          </Button>
        </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
