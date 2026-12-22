import { COLS } from '../core/content';

/** Everything in CSS pixels. P = pitch, C = corridor, R = room side. */
export interface Layout {
  w: number; h: number; dpr: number; rows: number;
  P: number; C: number; R: number; wall: number; ox: number; oy: number; W: number; H: number;
  /** Heights of the outside strips: queue above, till below. */
  Q: number; E: number;
  /** Visitor height and base ink width. */
  hf: number; lw: number;
  entX: number; exitX: number;
}
const CR = 0.225;
export function computeLayout(w: number, h: number, dpr: number, rows: number): Layout {
  const mx = Math.max(5, w * 0.014), my = Math.max(4, h * 0.012);
  const P = Math.max(20, Math.min((w - 2 * mx) / (COLS + CR + 0.14), (h - 2 * my) / (rows + CR + 0.14 + 0.78 + 0.52), 165));
  const C = P * CR, R = P - C, wall = Math.max(4, P * 0.07);
  const W = COLS * P + C, H = rows * P + C;
  const spare = Math.max(0, h - 2 * my - H - 2 * wall - 1.3 * P);
  const Q = 0.78 * P + Math.min(spare * 0.62, P * 0.95), E = 0.52 * P + Math.min(spare * 0.2, P * 0.3);
  const oy = Math.max(my, (h - (Q + E + H + 2 * wall)) / 2) + Q + wall, ox = (w - W) / 2;
  return {
    w, h, dpr, rows, P, C, R, wall, ox, oy, W, H, Q, E,
    hf: Math.max(12.5, Math.min(27, P * 0.235)), lw: Math.max(1.15, Math.min(2.5, 0.75 + R / 70)),
    entX: ox + C + R / 2, exitX: ox + C + (COLS - 1) * P + R / 2,
  };
}
export const roomX = (l: Layout, tile: number) => l.ox + l.C + (tile % COLS) * l.P;
export const roomY = (l: Layout, tile: number) => l.oy + l.C + Math.floor(tile / COLS) * l.P;
/** Tile whose pitch square contains the point, or -1. */
export function tileAt(l: Layout, x: number, y: number): number {
  const c = Math.floor((x - l.ox - l.C / 2) / l.P), r = Math.floor((y - l.oy - l.C / 2) / l.P);
  return c < 0 || c >= COLS || r < 0 || r >= l.rows ? -1 : r * COLS + c;
}
/** Tile under the pen: corners are left out so that a diagonal move does not touch the neighbours. */
export function penTile(l: Layout, x: number, y: number, k = 0.45): number {
  const t = tileAt(l, x, y);
  if (t < 0) return -1;
  const dx = Math.abs(x - roomX(l, t) - l.R / 2), dy = Math.abs(y - roomY(l, t) - l.R / 2), m = l.P * k;
  return dx < m && dy < m && dx + dy < m * 1.62 ? t : -1;
}
