/** The plan for the keyboard and screen readers: real cells laid exactly over the drawing, invisible until focused. */
import type { RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { content, t } from '../app';
import { COLS } from '../core/content';
import type { Tile } from '../core/types';
import { computeLayout, roomX, roomY } from '../render/layout';

export interface PlanGridProps {
  canvas: RefObject<HTMLCanvasElement | null>;
  label: string; help: string; id: string;
  rows: number; grid: (Tile | null)[]; blocked: number[]; route: number[];
  /** The current tool applied to the tile. False when refused. */
  onUse: (tile: number) => boolean;
  /** Takes back the last step. False when the route is already empty. */
  onUndo: () => boolean;
  onInspect?: (tile: number) => void;
}

export function PlanGrid(p: PlanGridProps) {
  const ui = t().grid, box = useRef<HTMLDivElement>(null), size = p.rows * COLS;
  const [at, setAt] = useState(0), [dim, setDim] = useState({ w: 0, h: 0 }), [used, setUsed] = useState<{ tile: number; ok: boolean; n: number } | null>(null);
  const now = Math.min(at, size - 1), l = computeLayout(dim.w || 300, dim.h || 300, 1, p.rows);
  useEffect(() => {
    const c = p.canvas.current!, ro = new ResizeObserver(() => setDim({ w: c.clientWidth, h: c.clientHeight }));
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  const what = (i: number) => {
    const room = p.grid[i]?.room;
    if (!room) return p.blocked.includes(i) ? ui.pillar : ui.free;
    const steps = p.route.flatMap((x, k) => (x === i ? [k + 1] : []));
    return `${content().rooms[room].name}, ${steps.length ? ui.steps(steps) : ui.offRoute}`;
  };
  const name = (i: number) => ui.cell(i + 1, Math.floor(i / COLS) + 1, (i % COLS) + 1, what(i));
  const say = (tile: number, ok: boolean) => setUsed((u) => ({ tile, ok, n: (u?.n ?? 0) + 1 }));
  const go = (i: number) => {
    setAt(i);
    box.current!.querySelectorAll<HTMLElement>('[role=gridcell]')[i]?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const col = now % COLS, k = e.key;
    const to = k === 'ArrowRight' && col < COLS - 1 ? now + 1 : k === 'ArrowLeft' && col > 0 ? now - 1
      : k === 'ArrowDown' && now + COLS < size ? now + COLS : k === 'ArrowUp' && now >= COLS ? now - COLS
        : k === 'Home' ? now - col : k === 'End' ? now - col + COLS - 1 : now;
    if (k.startsWith('Arrow') || k === 'Home' || k === 'End') { e.preventDefault(); if (to !== now) go(to); }
    else if (k === 'Backspace') { e.preventDefault(); if (p.onUndo()) say(-1, true); }
    else if ((k === 'i' || k === 'I') && p.onInspect) { e.preventDefault(); p.onInspect(now); }
  };
  // A trailing space makes the same sentence new for the screen reader.
  const said = !used ? '' : (used.tile < 0 ? ui.undone(p.route.length) : used.ok ? ui.done(what(used.tile)) : ui.refused(what(used.tile))) + (used.n % 2 ? '\u00a0' : '');
  return (
    <>
      <div class="plangrid" role="grid" ref={box} aria-label={p.label} aria-describedby={`${p.id}-help`} aria-rowcount={p.rows} aria-colcount={COLS} onKeyDown={onKey}>
        {Array.from({ length: p.rows }, (_, r) => (
          <div role="row" key={r}>
            {Array.from({ length: COLS }, (_, c) => {
              const i = r * COLS + c;
              return (
                <button type="button" role="gridcell" key={i} tabIndex={i === now ? 0 : -1} aria-label={name(i)} aria-keyshortcuts={p.onInspect && p.grid[i] ? 'I' : undefined}
                  style={{ left: `${roomX(l, i)}px`, top: `${roomY(l, i)}px`, width: `${l.R}px`, height: `${l.R}px` }}
                  onFocus={() => setAt(i)} onClick={() => say(i, p.onUse(i))} />
              );
            })}
          </div>
        ))}
      </div>
      <p class="sr" id={`${p.id}-help`}>{p.help}</p>
      <p class="sr" role="status">{said}</p>
    </>
  );
}
