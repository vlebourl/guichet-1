import { COLS } from '../core/content';
import { Ink, MONO, SANS, prng, type Ctx, type Palette } from './ink';
import { roomX, roomY, type Layout } from './layout';

/** Queue slots outside the building, slot 0 at the door. */
export interface Queue { n: number; x: Float32Array; y: Float32Array; d: Int8Array; rows: number; gap: number; sp: number }

export function buildQueue(l: Layout): Queue {
  const sp = l.hf * 0.66, gap = l.hf * 1.42, base = l.oy - l.wall - 1.5, x: number[] = [], y: number[] = [], d: number[] = [];
  const rows = Math.max(1, Math.min(4, Math.floor((l.Q - l.hf * 0.35) / gap)));
  const right = l.ox + l.W - l.hf * 0.5, left = l.ox + l.P * 1.3;
  for (let r = 0; r < rows; r++) {
    const a = r ? left : l.entX + l.hf * 0.2, len = right - a, n = Math.floor(len / sp), yy = base - r * gap;
    for (let i = 0; i <= n; i++) {
      x.push(r % 2 ? right - i * sp : a + i * sp + (r ? 0 : 0)); y.push(yy); d.push(r % 2 ? 1 : -1);
    }
    if (r < rows - 1) { x.push(r % 2 ? left - sp * 0.3 : right + sp * 0.3); y.push(yy - gap / 2); d.push(r % 2 ? 1 : -1); }
  }
  return { n: x.length, x: Float32Array.from(x), y: Float32Array.from(y), d: Int8Array.from(d), rows, gap, sp };
}

/** Everything that does not move: paper, walls, corridors, empty lots, pillars, outside furniture. */
export function drawBase(c: Ctx, l: Layout, p: Palette, q: Queue, blocked: number[], loop: boolean, stairs: boolean, chapter: number, fr: boolean): void {
  const { w, h, ox, oy, W, H, wall, P, C, R, rows } = l, rnd = prng(5 + chapter), k = new Ink(c, 77 + chapter, p.ink, l.lw, 0.55);
  c.fillStyle = p.paper; c.fillRect(0, 0, w, h);
  // Paper fibres
  c.lineWidth = 0.7; c.strokeStyle = p.faint; c.globalAlpha = 0.6; c.beginPath();
  for (let i = 0, n = (w * h) / 1500; i < n; i++) { const x = rnd() * w, y = rnd() * h, a = rnd() * 6; c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 3.5, y + Math.sin(a) * 3.5); }
  c.stroke(); c.globalAlpha = 1;

  // Building: hatched wall section, then the corridor floor
  const X0 = ox - wall, Y0 = oy - wall, X1 = ox + W + wall, Y1 = oy + H + wall;
  k.hatch(X1, Y0 + 8, 4, Y1 - Y0 - 4, 5, 0.6).hatch(X0 + 8, Y1, X1 - X0 - 4, 4, 5, 0.6);
  c.fillStyle = p.room; c.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
  k.hatch(X0, Y0, X1 - X0, Y1 - Y0, Math.max(3.4, wall * 0.62), 0.62);
  c.fillStyle = p.floor; c.fillRect(ox, oy, W, H);
  if (loop) c.setLineDash([C, C * 0.8]);
  k.rect(X0, Y0, X1 - X0, Y1 - Y0, null, 1.45).rect(ox, oy, W, H, null, 1);
  c.setLineDash([]);

  // Floor tiles at the corridor crossings
  c.fillStyle = p.soft; c.globalAlpha = 0.5;
  for (let r = 0; r <= rows; r++) for (let i = 0; i <= COLS; i++) { const x = ox + C / 2 + i * P, y = oy + C / 2 + r * P; c.fillRect(x - 1, y - 1, 2, 2); }
  c.globalAlpha = 1;
  if (stairs) {
    c.strokeStyle = p.soft; c.lineWidth = l.lw * 0.75; c.beginPath();
    for (let r = 0; r < rows; r++) for (let i = 0; i <= COLS; i++) for (let s = -3; s <= 3; s++) {
      const x = ox + C / 2 + i * P, y = oy + C + r * P + R / 2 + s * R * 0.085, e = C * 0.36;
      c.moveTo(x - e, y); c.lineTo(x + e, y);
    }
    c.stroke();
  }

  // Lots
  for (let t = 0; t < COLS * rows; t++) {
    const x = roomX(l, t), y = roomY(l, t);
    if (blocked.includes(t)) {
      c.fillStyle = p.room; c.fillRect(x, y, R, R);
      k.hatch(x, y, R, R, Math.max(4, R * 0.1), 0.85).hatch(x, y, R, R, Math.max(4, R * 0.1), 0.6, p.ink, -1);
      k.rect(x, y, R, R, null, 1.6);
      continue;
    }
    c.setLineDash([1.5, 4]); c.lineWidth = l.lw * 0.8; c.strokeStyle = p.soft; c.strokeRect(x + 1.5, y + 1.5, R - 3, R - 3); c.setLineDash([]);
    const s = Math.max(7.5, R * 0.13);
    k.text(`${fr ? 'Case' : 'Box'} ${String(t + 1).padStart(2, '0')}`, x + R * 0.08, y + R * 0.08 + s * 0.8, s, p.soft, SANS, 500, 'left');
  }

  door(k, l, p, l.entX, oy, -1);
  door(k, l, p, l.exitX, oy + H, 1);

  // Queue barriers
  const f = Math.max(10, Math.min(17, P * 0.165)), left = ox + P * 1.3, right = ox + W;
  for (let r = 1; r < q.rows; r++) {
    const y = oy - wall - 1.5 - r * q.gap + q.gap * 0.16, a = r % 2 ? ox + P * 1.05 : left, b = r % 2 ? right - l.hf * 0.9 : right + 2, n = Math.max(3, Math.round((b - a) / (P * 0.75)));
    c.strokeStyle = p.red; c.lineWidth = l.lw * 0.9; c.beginPath();
    for (let i = 0; i < n; i++) { const u = a + ((b - a) * i) / n, v = a + ((b - a) * (i + 1)) / n; c.moveTo(u, y - q.gap * 0.36); c.quadraticCurveTo((u + v) / 2, y - q.gap * 0.18, v, y - q.gap * 0.36); }
    c.stroke();
    for (let i = 0; i <= n; i++) { const u = a + ((b - a) * i) / n; k.path([u, y - q.gap * 0.42, u, y]).done(null, 1.1); k.path([u - 2.5, y, u + 2.5, y]).done(null, 1.1); }
  }
  // Entrance sign
  const sy = oy - wall - q.gap * 1.12;
  k.text(fr ? 'ENTRÉE' : 'ENTRANCE', ox, sy, f, p.ink, SANS, 700, 'left');

  // Till, exit label and title block
  const by = oy + H + wall, tw = P * 0.4, tx = l.exitX - P * 0.42 - tw, ty = by + Math.min(l.E * 0.86, P * 0.48), th = Math.min(P * 0.3, l.E * 0.55);
  k.rect(tx, ty - th * 0.5, tw, th * 0.5, p.room, 1.1).hatch(tx + 2, ty - th * 0.42, tw - 4, th * 0.34, 4, 0.5);
  k.poly([tx + tw * 0.1, ty - th * 0.5, tx + tw * 0.24, ty - th, tx + tw * 0.9, ty - th, tx + tw * 0.9, ty - th * 0.5], p.paper, 1);
  k.rect(tx + tw * 0.42, ty - th * 1.2, tw * 0.46, th * 0.3, p.ink, 0.7);
  c.fillStyle = p.ink;
  for (let i = 0; i < 6; i++) c.fillRect(tx + tw * (0.3 + (i % 3) * 0.17), ty - th * (0.84 - Math.floor(i / 3) * 0.17), Math.max(1.4, tw * 0.09), Math.max(1.2, th * 0.08));
  k.text(fr ? 'SORTIE' : 'EXIT', tx - P * 0.08, by + f * 1.35, f, p.ink, SANS, 700, 'right');
  if (l.E > f * 2.6) k.text(fr ? 'ET CAISSE' : 'AND TILL', tx - P * 0.08, by + f * 2.35, f * 0.86, p.ink, SANS, 600, 'right');
  const tall = l.E > f * 3, bw = P * 2.35, bh = f * 2.35, bx = ox - wall, bt = by + f * 0.55 + 2;
  // Title block only when it fits whole under the building.
  if (bt + bh + 3 > h || !tall) return;
  k.rect(bx, bt, bw, bh, null, 0.8);
  k.text(fr ? "PLAN D'ÉVACUATION" : 'EVACUATION PLAN', bx + f * 0.45, bt + f, f * 0.86, p.ink, SANS, 700, 'left');
  k.text(fr ? 'Issue non garantie' : 'Exit not guaranteed', bx + f * 0.45, bt + f * 1.98, f * 0.8, p.soft, MONO, 400, 'left');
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
