import { ROOMS } from '../core/content';
import type { BoardHost } from '../contracts';
import { penTile, type Layout } from './layout';
import type { Geo } from './route';
import { badgeRadius } from './route';

export type Mode = 'none' | 'press' | 'trace';
/** What the drawing code reads to show the gesture in progress. */
export interface Hand {
  mode: Mode; x: number; y: number; over: boolean; touch: boolean;
  draft: number[] | null; draftVersion: number;
  /** Seconds of "no more ink" feedback left. */
  dry: number;
}
export interface GestureHooks {
  layout(): Layout; geo(): Geo | null;
  /** True when the pointer caught the inspector. */
  inspector(x: number, y: number): boolean;
  /** Without the pen, the whole plan is one big button. */
  stamp(): void;
  refused(tile: number): void;
}

export class Gestures {
  hand: Hand = { mode: 'none', x: 0, y: 0, over: false, touch: false, draft: null, draftVersion: 0, dry: 0 };
  private id = -1; private x0 = 0; private y0 = 0; private inside = -1; private px = 0; private py = 0;
  private ac = new AbortController();

  constructor(private cv: HTMLCanvasElement, private host: BoardHost, private k: GestureHooks) {
    const o = { signal: this.ac.signal };
    cv.addEventListener('pointerdown', (e) => this.down(e), o);
    cv.addEventListener('pointermove', (e) => this.move(e), o);
    cv.addEventListener('pointerup', (e) => this.up(e, false), o);
    cv.addEventListener('pointercancel', (e) => this.up(e, true), o);
    // Fires after a normal release too, when `id` is already cleared.
    cv.addEventListener('lostpointercapture', (e) => this.up(e, true), o);
    cv.addEventListener('pointerleave', (e) => { if (e.pointerId !== this.id) this.hand.over = false; }, o);
    cv.addEventListener('contextmenu', (e) => e.preventDefault(), o);
  }
  destroy(): void { this.ac.abort(); }
  /** Interrupted: an unfinished drawing is dropped and the route in force is given back. */
  reset(): void {
    const h = this.hand, drawing = h.mode === 'trace';
    h.mode = 'none'; h.draft = null; this.id = -1;
    if (drawing) this.host.onRoute(this.host.state().run.route.slice(), true);
  }
  /** Keyboard and screen reader: one more step with the pen. */
  activate(t: number): boolean {
    const id = this.room(t), { host } = this, { route } = host.state().run;
    if (this.hand.mode !== 'none') return false;
    if (!id || ROOMS[id].passive || route[route.length - 1] === t || route.length >= host.derived().maxRoute || !host.accepts(route, t)) { this.k.refused(t); return false; }
    host.sfx('step', (route.length + 1) / host.derived().maxRoute);
    host.onRoute([...route, t], true);
    return true;
  }
  tick(dt: number): void { this.hand.dry = Math.max(0, this.hand.dry - dt); }

  private room(t: number) { return t < 0 ? undefined : this.host.state().run.grid[t]?.room; }
  private local(e: PointerEvent): [number, number] {
    const r = this.cv.getBoundingClientRect(), l = this.k.layout();
    return [((e.clientX - r.left) * l.w) / (r.width || 1), ((e.clientY - r.top) * l.h) / (r.height || 1)];
  }
  private atEntrance(x: number, y: number): boolean {
    const l = this.k.layout();
    return Math.abs(x - l.entX) < Math.max(26, l.P * 0.5) && y < l.oy + l.C * 0.55 && y > l.oy - l.wall - Math.max(40, l.hf * 2.6);
  }
  private atLastNumber(x: number, y: number): boolean {
    const g = this.k.geo();
    if (!g || !g.n) return false;
    const r = Math.max(this.hand.touch ? 19 : 14, badgeRadius(this.k.layout()) * 1.7);
    return Math.hypot(x - g.bx[g.n - 1], y - g.by[g.n - 1]) < r;
  }

  private down(e: PointerEvent): void {
    if (e.button > 0) return;
    const [x, y] = this.local(e), h = this.hand;
    if (h.mode !== 'none') return;
    e.preventDefault();
    h.x = this.x0 = x; h.y = this.y0 = y; h.over = true; h.touch = e.pointerType !== 'mouse';
    if (this.k.inspector(x, y)) return;
    if (!this.host.state().run.manual) { this.k.stamp(); return; }
    this.id = e.pointerId;
    try { this.cv.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    // The pen waits for a move or a release before writing.
    if (this.atEntrance(x, y)) this.trace([], -1, x, y); else h.mode = 'press';
  }
  /** The pen touches the paper where the finger landed: on from the last number, or straight to that room. */
  private write(x: number, y: number): void {
    const route = this.host.state().run.route, last = route[route.length - 1];
    if (this.atLastNumber(x, y)) { this.trace(route.slice(), last, x, y); return; }
    const t = penTile(this.k.layout(), x, y, 0.5), at = t < 0 ? -1 : route.lastIndexOf(t);
    // Already on the route and no second visit allowed: the drawing starts again from there.
    if (at >= 0 && t !== last && !this.host.accepts(route, t)) { this.trace(route.slice(0, at + 1), t, x, y); this.changed('undo'); return; }
    this.trace(route.slice(), t === last ? t : -1, x, y);
    if (t >= 0 && t !== last) { this.inside = t; this.visit(t, false); }
  }

  private trace(base: number[], inside: number, x: number, y: number): void {
    const h = this.hand;
    h.mode = 'trace'; h.draft = base; h.draftVersion++; h.dry = 0; this.inside = inside; this.px = x; this.py = y;
    this.host.sfx('step', 0.2);
    if (!base.length) this.host.onRoute([], false);
  }

  private move(e: PointerEvent): void {
    const h = this.hand, [x, y] = this.local(e);
    if (this.id < 0 || h.mode === 'none') { h.x = x; h.y = y; h.over = true; h.touch = e.pointerType !== 'mouse'; return; }
    if (e.pointerId !== this.id) return;
    e.preventDefault();
    if (h.mode === 'press' && Math.hypot(x - this.x0, y - this.y0) > (h.touch ? 10 : 6)) this.write(this.x0, this.y0);
    h.x = x; h.y = y;
    if (h.mode === 'trace') {
      const list = e.getCoalescedEvents?.() ?? [];
      for (const q of list) { const [a, b] = this.local(q); this.follow(a, b); }
      this.follow(x, y);
    }
  }

  /** Walks from the previous point to this one so that a fast finger never jumps over a room. */
  private follow(x: number, y: number): void {
    const l = this.k.layout(), dx = x - this.px, dy = y - this.py, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / Math.max(2, l.P * 0.06)));
    for (let i = 1; i <= n; i++) {
      const u = this.px + (dx * i) / n, v = this.py + (dy * i) / n;
      if (this.inside >= 0) { if (penTile(l, u, v, 0.5) === this.inside) continue; this.inside = -1; }
      const t = penTile(l, u, v, 0.43);
      if (t >= 0) { this.inside = t; this.visit(t, true); }
      else if (this.hand.draft!.length === 1 && this.atEntrance(u, v) && v < l.oy) { this.hand.draft!.pop(); this.changed('undo'); }
    }
    this.px = x; this.py = y;
  }
  private visit(t: number, undo: boolean): void {
    const d = this.hand.draft!, id = this.room(t), n = d.length;
    if (!id || ROOMS[id].passive || d[n - 1] === t) return;
    if (undo && n > 1 && d[n - 2] === t) { d.pop(); this.changed('undo'); return; }
    if (n >= this.host.derived().maxRoute) { if (this.hand.dry < 0.5) this.host.sfx('deny', 0.6); this.hand.dry = 0.9; return; }
    if (!this.host.accepts(d, t)) return;
    d.push(t); this.changed('step');
  }
  private changed(s: 'step' | 'undo'): void {
    const h = this.hand, d = h.draft!;
    h.draftVersion++; h.dry = 0;
    this.host.sfx(s, d.length / Math.max(1, this.host.derived().maxRoute));
    this.host.onRoute(d.slice(), false);
  }
  private commit(): void {
    const h = this.hand, d = h.draft!;
    // Touching the entrance without drawing anything must not erase the route.
    if (!d.length) { this.reset(); return; }
    h.mode = 'none'; h.draft = null; this.host.onRoute(d, true);
  }
  private up(e: PointerEvent, cancelled: boolean): void {
    const h = this.hand;
    if (e.pointerId !== this.id) return;
    if (h.touch) h.over = false;
    if (cancelled) { this.reset(); return; }
    this.id = -1;
    const [x, y] = this.local(e);
    if (h.mode === 'press') { this.write(this.x0, this.y0); this.commit(); }
    else if (h.mode === 'trace') { this.follow(x, y); this.commit(); }
  }
}
