import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { connections, title } from "./knowledge";

type Point = { x: number; y: number; vx: number; vy: number; path: string };
export default function Graph({
  paths,
  edges,
  active,
  open,
  close,
}: {
  paths: string[];
  edges: ReturnType<typeof connections>;
  active: string | null;
  open: (p: string) => void;
  close: () => void;
}) {
  const visible = useRef<string | null>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const [query, setQuery] = useState(""),
    [local, setLocal] = useState(false);
  const [count, setCount] = useState(0);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const css = getComputedStyle(canvas);
    const color = (token: string) => css.getPropertyValue("--" + token).trim();
    const links = new Set([active]);
    for (const e of edges) {
      if (e.from === active && e.to) links.add(e.to);
      if (e.to === active) links.add(e.from);
    }
    const nodes: Point[] = paths
      .filter(
        (p) =>
          (!local || links.has(p)) &&
          p.toLowerCase().includes(query.toLowerCase()),
      )
      .map((path, i) => {
        const r = 68 * Math.sqrt(i);
        return {
          path,
          x: r * Math.cos(i * 2.4),
          y: r * Math.sin(i * 2.4),
          vx: 0,
          vy: 0,
        };
      });
    visible.current = nodes.length === 1 ? nodes[0].path : null;
    setCount(nodes.length);
    const byPath = new Map(nodes.map((n) => [n.path, n]));
    const lines = edges.flatMap((e) => {
      const a = byPath.get(e.from),
        b = e.to && byPath.get(e.to);
      return a && b ? [[a, b]] : [];
    });
    let w = 0,
      h = 0,
      scale = 1,
      dx = 0,
      dy = 0,
      frame = 0,
      step = 0;
    let hover: Point | undefined,
      drag: { x: number; y: number; dx: number; dy: number } | undefined;
    function draw() {
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2 + dx, h / 2 + dy);
      ctx.scale(scale, scale);
      const neighbors = new Set<Point>();
      ctx.lineWidth = 1 / scale;
      for (const [a, b] of lines) {
        const lit = a === hover || b === hover;
        if (lit) {
          neighbors.add(a);
          neighbors.add(b);
        }
        ctx.strokeStyle = color(lit ? "accent" : "line");
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.textAlign = "center";
      ctx.font = "12px Segoe UI, sans-serif";
      for (const n of nodes) {
        const selected = n.path === active || n === hover || neighbors.has(n);
        ctx.fillStyle = color(selected ? "accent" : "text-secondary");
        ctx.beginPath();
        ctx.arc(n.x, n.y, selected ? 8 : 5, 0, Math.PI * 2);
        ctx.fill();
        if (scale > 0.55 || selected) {
          ctx.fillStyle = color("text-primary");
          ctx.fillText(title(n.path), n.x, n.y + 23, 126);
        }
      }
      ctx.restore();
    }
    function relax() {
      for (const [a, b] of lines) {
        const x = b.x - a.x,
          y = b.y - a.y,
          d = Math.max(1, Math.hypot(x, y)),
          force = ((d - 160) * 0.025) / d;
        a.vx += x * force;
        a.vy += y * force;
        b.vx -= x * force;
        b.vy -= y * force;
      }
      // A spatial hash bounds repulsion to adjacent cells.
      const cells = new Map<string, Point[]>();
      for (const a of nodes) {
        const x = Math.floor(a.x / 125),
          y = Math.floor(a.y / 125);
        for (let i = x - 1; i <= x + 1; i++)
          for (let j = y - 1; j <= y + 1; j++) {
            for (const b of cells.get(i + ":" + j) ?? []) {
              const rx = a.x - b.x,
                ry = a.y - b.y,
                d = Math.max(1, Math.hypot(rx, ry));
              if (d > 125) continue;
              const f = ((125 - d) * 0.055) / d;
              a.vx += rx * f;
              a.vy += ry * f;
              b.vx -= rx * f;
              b.vy -= ry * f;
            }
          }
        const key = x + ":" + y;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key)!.push(a);
      }
      for (const a of nodes) {
        a.x += a.vx = (a.vx - a.x * 0.002) * 0.72;
        a.y += a.vy = (a.vy - a.y * 0.002) * 0.72;
      }
      draw();
      if (++step < 70) frame = requestAnimationFrame(relax);
    }
    const resize = new ResizeObserver(() => {
      const ratio = window.devicePixelRatio || 1;
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      scale = Math.min(
        1.3,
        Math.min(w, h) / (158 * Math.sqrt(nodes.length || 1)),
      );
      draw();
    });
    resize.observe(canvas);
    if (
      nodes.length < 1500 &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      frame = requestAnimationFrame(relax);
    canvas.onwheel = (e) => {
      e.preventDefault();
      const next = Math.max(
        0.015,
        Math.min(6, scale * Math.exp(-e.deltaY * 0.0015)),
      );
      dx += (e.offsetX - w / 2 - dx) * (1 - next / scale);
      dy += (e.offsetY - h / 2 - dy) * (1 - next / scale);
      scale = next;
      draw();
    };
    const hit = (x: number, y: number) =>
      nodes.find(
        (n) =>
          Math.hypot(
            n.x * scale + dx + w / 2 - x,
            n.y * scale + dy + h / 2 - y,
          ) < Math.max(9, scale * 9),
      );
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.offsetX, y: e.offsetY, dx, dy };
    };
    canvas.onpointermove = (e) => {
      if (drag) {
        dx = drag.dx + e.offsetX - drag.x;
        dy = drag.dy + e.offsetY - drag.y;
      }
      hover = hit(e.offsetX, e.offsetY);
      canvas.style.cursor = hover ? "pointer" : "grab";
      canvas.title = hover?.path ?? "";
      draw();
    };
    canvas.onpointerup = (e) => {
      if (drag && Math.hypot(e.offsetX - drag.x, e.offsetY - drag.y) < 5) {
        const n = hit(e.offsetX, e.offsetY);
        if (n) open(n.path);
      }
      drag = undefined;
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      cancelAnimationFrame(frame);
      resize.disconnect();
      canvas.onpointerdown =
        canvas.onpointermove =
        canvas.onpointerup =
        canvas.onwheel =
          null;
    };
  }, [paths, edges, active, local, query, close, open]);
  return (
    <div className="vault-overlay">
      <section
        className="graph-view"
        role="dialog"
        aria-label="Knowledge graph"
      >
        <header>
          <strong>Knowledge graph</strong>
          <span>
            {count} {count === 1 ? "note" : "notes"}
          </span>
          <input
            type="search"
            aria-label="Filter graph"
            placeholder="Filter notes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && count === 1) {
                const path = visible.current;
                if (path) open(path);
              }
            }}
          />
          <button aria-pressed={!local} onClick={() => setLocal(false)}>
            All notes
          </button>
          <button
            aria-pressed={local}
            disabled={!active}
            onClick={() => setLocal(true)}
          >
            Local · 1 hop
          </button>
          <button
            className="icon-button"
            aria-label="Close graph"
            onClick={close}
          >
            <X />
          </button>
        </header>
        <canvas
          ref={ref}
          aria-label="Drag to pan, scroll to zoom, click to open a note"
        />
        <footer>Drag to pan · Scroll to zoom · Click a note to open</footer>
      </section>
    </div>
  );
}
