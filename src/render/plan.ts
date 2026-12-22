import { COLS } from '../core/content';
import { Ink, SANS, type Ctx, type Palette } from './ink';
import { roomX, roomY, type Layout } from './layout';
import { drawBarrier, drawFloor, drawFurniture, drawOutsideWorld, drawQuay, drawSign, drawWalls } from './scenery';

/** Queue slots outside the building, slot 0 at the door. One line that never ends: it leaves by the edge of the sheet. */
export interface Queue { n: number; x: Float32Array; y: Float32Array; d: Int8Array; gap: number; sp: number; sign: number }

export function buildQueue(l: Layout): Queue {
  const sp = l.hf * 0.66, gap = l.hf * 1.3, y = l.oy - l.wall - 1.5, from = l.entX + l.hf * 0.2, n = Math.min(250, Math.ceil((l.w + l.hf - from) / sp) + 1);
  // The name of the place stands above the queue.
  const sign = Math.max(17, Math.min(y - Math.max(0, l.oy - l.Q) - gap + 2, l.P * 0.6, 80));
  return { n, x: Float32Array.from({ length: n }, (_, i) => from + i * sp), y: new Float32Array(n).fill(y), d: new Int8Array(n).fill(-1), gap, sp, sign };
}

export interface Site {
  blocked: number[]; loop: boolean; stairs: boolean; chapter: number; fr: boolean; name: string;
  /** Free lots with their numbers: only for the player who draws. */
  lots: boolean;
}
/** Everything that does not move: paper, walls, corridors, pillars, outside furniture. */
export function drawBase(c: Ctx, l: Layout, p: Palette, q: Queue, site: Site): void {
  const { ox, oy, W, H, wall, P, C, R, rows, cols } = l, { blocked, loop, stairs, chapter, fr, name } = site, k = new Ink(c, 77 + chapter, p.ink, l.lw, 0.55);
  drawOutsideWorld(k, l, p, chapter);
  drawQuay(k, l, p, chapter, q.gap);
  drawWalls(k, l, p, chapter, loop);
  drawFloor(k, l, p, chapter);

  // Floor tiles at the corridor crossings
  c.fillStyle = p.soft; c.globalAlpha = 0.5;
  for (let r = 0; r <= rows; r++) for (let i = 0; i <= cols; i++) { const x = ox + C / 2 + i * P, y = oy + C / 2 + r * P; c.fillRect(x - 1, y - 1, 2, 2); }
  c.globalAlpha = 1;
  if (stairs) {
    c.strokeStyle = p.soft; c.lineWidth = l.lw * 0.75; c.beginPath();
    for (let r = 0; r < rows; r++) for (let i = 0; i <= cols; i++) for (let s = -3; s <= 3; s++) {
      const x = ox + C / 2 + i * P, y = oy + C + r * P + R / 2 + s * R * 0.085, e = C * 0.36;
      c.moveTo(x - e, y); c.lineTo(x + e, y);
    }
    c.stroke();
  }

  // Lots
  for (let t = 0; t < COLS * rows; t++) {
    if (t % COLS >= cols) continue;
    const x = roomX(l, t), y = roomY(l, t);
    if (blocked.includes(t)) {
      c.fillStyle = p.room;
      if (chapter === 5) { asteroid(k, p, x + R / 2, y + R / 2, R * 0.46, t); continue; }
      c.fillRect(x, y, R, R);
      if (chapter === 3) { booth(k, p, x, y, R); continue; }
      k.hatch(x, y, R, R, Math.max(4, R * 0.1), 0.85).hatch(x, y, R, R, Math.max(4, R * 0.1), 0.6, p.ink, -1);
      k.rect(x, y, R, R, null, 1.6);
      continue;
    }
    if (!site.lots) continue;
    c.setLineDash([1.5, 4]); c.lineWidth = l.lw * 0.8; c.strokeStyle = p.soft; c.strokeRect(x + 1.5, y + 1.5, R - 3, R - 3); c.setLineDash([]);
    const s = Math.max(7.5, R * 0.13);
    k.text(`${fr ? 'Case' : 'Box'} ${String(t + 1).padStart(2, '0')}`, x + R * 0.08, y + R * 0.08 + s * 0.8, s, p.soft, SANS, 500, 'left');
  }

  door(k, l, p, l.entX, oy, -1);
  door(k, l, p, l.exitX, oy + H, 1);

  drawFurniture(k, l, p, chapter);
  // Behind the queue, what keeps it in line
  const f = Math.max(10, Math.min(17, P * 0.165));
  drawBarrier(k, l, p, chapter, l.entX + l.hf * 1.2, l.w + l.P * 0.4, oy - wall - 1.5 - l.hf * 0.3, q.gap);
  const doorW = Math.min(R * 0.62, C * 2.2), sy = oy - wall - 5;
  if (l.entX - doorW / 2 - ox > f * 3.6) k.text(fr ? 'ENTRÉE' : 'ENTRANCE', ox, sy, f, p.ink, SANS, 700, 'left');
  const span = Math.max(W, Math.min(l.w - 12, 300)), mid = ox + W / 2;
  drawSign(k, l, p, chapter, name, mid - span / 2, mid + span / 2, oy - wall - q.gap - 3, q.sign);

  // Till, exit label and title block
  const by = oy + H + wall, tw = P * 0.4, tx = l.exitX - P * 0.42 - tw, ty = by + Math.min(l.E * 0.86, P * 0.48), th = Math.min(P * 0.3, l.E * 0.55);
  k.rect(tx, ty - th * 0.5, tw, th * 0.5, p.room, 1.1).hatch(tx + 2, ty - th * 0.42, tw - 4, th * 0.34, 4, 0.5);
  k.poly([tx + tw * 0.1, ty - th * 0.5, tx + tw * 0.24, ty - th, tx + tw * 0.9, ty - th, tx + tw * 0.9, ty - th * 0.5], p.paper, 1);
  k.rect(tx + tw * 0.42, ty - th * 1.2, tw * 0.46, th * 0.3, p.ink, 0.7);
  c.fillStyle = p.ink;
  for (let i = 0; i < 6; i++) c.fillRect(tx + tw * (0.3 + (i % 3) * 0.17), ty - th * (0.84 - Math.floor(i / 3) * 0.17), Math.max(1.4, tw * 0.09), Math.max(1.2, th * 0.08));
  if (tx - P * 0.08 < f * 3.6) return;
  k.text(fr ? 'SORTIE' : 'EXIT', tx - P * 0.08, by + f * 1.35, f, p.ink, SANS, 700, 'right');
  if (l.E > f * 2.6) k.text(fr ? 'ET CAISSE' : 'AND TILL', tx - P * 0.08, by + f * 2.35, f * 0.86, p.ink, SANS, 600, 'right');
}

/** Opening in the outer wall with the quarter-circle of an architect's door. */
function door(k: Ink, l: Layout, p: Palette, x: number, y: number, dir: number): void {
  const c = k.c, w = Math.min(l.R * 0.62, l.C * 2.2), a = x - w / 2, b = x + w / 2, y1 = y + dir * l.wall;
  c.fillStyle = p.floor; c.fillRect(a, Math.min(y - dir, y1 + dir * 1.5), w, l.wall + 2.5);
  k.path([a, y, a, y1]).done(null, 1.5).path([b, y, b, y1]).done(null, 1.5);
  c.strokeStyle = p.soft; c.lineWidth = l.lw * 0.7; c.setLineDash([2, 2.5]);
  const r = Math.min(w * 0.8, l.E * 0.7);
  c.beginPath(); if (dir > 0) c.arc(a, y1, r, 0, Math.PI / 2); c.stroke(); c.setLineDash([]);
  if (dir > 0) k.path([a, y1, a, y1 + r]).done(null, 1.3);
}

/** Blocked tiles of the galactic station: nobody dares to move an asteroid. */
function asteroid(k: Ink, p: Palette, x: number, y: number, r: number, seed: number): void {
  const n = 11, pts: number[] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, q = r * (0.8 + 0.24 * Math.abs(Math.sin(i * 2.3 + seed))); pts.push(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  k.poly(pts, p.soft, 1.5);
  for (const [a, b, s] of [[-0.3, -0.25, 0.24], [0.35, 0.1, 0.18], [-0.1, 0.42, 0.15], [0.2, -0.5, 0.1]]) k.oval(x + a * r, y + b * r, s * r, s * r * 0.85, p.floor, 0.9);
}
/** Interpreters' cabin: a window, a head, a headset. */
function booth(k: Ink, p: Palette, x: number, y: number, R: number): void {
  k.rect(x, y, R, R, p.blueSoft, 1.6).rect(x + R * 0.12, y + R * 0.12, R * 0.76, R * 0.5, p.room, 1.1);
  k.path([x + R * 0.28, y + R * 0.62, x + R * 0.34, y + R * 0.5, x + R * 0.66, y + R * 0.5, x + R * 0.72, y + R * 0.62]).done(p.ink, 0.8);
  k.oval(x + R * 0.5, y + R * 0.37, R * 0.1, R * 0.12, p.paper, 1);
  k.path([x + R * 0.38, y + R * 0.38, x + R * 0.4, y + R * 0.24, x + R * 0.6, y + R * 0.24, x + R * 0.62, y + R * 0.38]).done(null, 1.4, p.blue);
  k.hatch(x + R * 0.12, y + R * 0.7, R * 0.76, R * 0.2, 5, 0.7);
}
