import { COLS } from '../core/content';
import type { RouteResult } from '../core/types';
import { SANS, prng, scribble, type Ctx, type Palette } from './ink';
import type { Layout } from './layout';

/**
 * Geometry of one drawn route. Legs run in the corridors: leg 0 starts at the entrance, leg n ends outside the exit.
 * Two polylines per leg: `p*` for the shaky pen, `a*` for the feet of the visitors. A route may use the same
 * corridor many times: each leg gets its own lane.
 */
export interface Geo {
  id: number; n: number; route: number[]; rows: number;
  px: Float32Array; py: Float32Array; pBrk: Uint8Array; pStart: Int32Array;
  ax: Float32Array; ay: Float32Array; aStart: Int32Array;
  /** Seconds to walk each leg at normal speed. */
  dur: Float32Array;
  stopX: Float32Array; stopY: Float32Array;
  /** Step badges, stacked on the top-left corner of the room. */
  bx: Float32Array; by: Float32Array; br: number;
}

type Lane = { a: number; b: number; lane: number };
const laneOffset = (i: number) => (i % 2 ? (i + 1) / 2 : -i / 2);
const NAN = NaN;

export function badgeRadius(l: Layout): number { return Math.max(6, Math.min(13, l.R * 0.135)); }

export function buildGeo(l: Layout, route: number[], wrap: boolean, id: number): Geo {
  const n = route.length, { P, C, R, ox, oy, W, H, rows, cols } = l;
  const visits = new Map<number, number>(), nth: number[] = [];
  for (const t of route) { nth.push(visits.get(t) ?? 0); visits.set(t, (visits.get(t) ?? 0) + 1); }

  // Door slots: several visits to one room stand side by side.
  const slotX = (i: number) => {
    const t = route[i], k = visits.get(t)!, step = Math.min(R * 0.17, (R * 0.5) / k);
    return ox + C + (t % COLS) * P + R / 2 + (nth[i] - (k - 1) / 2) * step;
  };
  const hall = new Map<number, Lane[]>();
  const alloc = (key: number, u: number, v: number): Lane => {
    const a = Math.min(u, v) + 1, b = Math.max(u, v) - 1, list = hall.get(key) ?? [];
    let lane = 0;
    while (list.some((q) => q.lane === lane && q.a < b && q.b > a)) lane++;
    const e = { a, b, lane };
    list.push(e); hall.set(key, list);
    return e;
  };
  const crowd = (key: number, u: number, v: number) => {
    const a = Math.min(u, v), b = Math.max(u, v);
    let k = 0;
    for (const q of hall.get(key) ?? []) if (q.a < b && q.b > a) k++;
    return k;
  };
  const HY = (r: number) => oy + C / 2 + (r + 1) * P, VX = (c: number) => ox + C / 2 + c * P;
  const V = 100;

  // Pass 1: choose corridors and lanes. Pass 2 (below) turns lanes into coordinates.
  type Leg = { xa: number; xb: number; ra: number; rb: number; vc: number; dirH: number; dirV: number; h1?: Lane; h2?: Lane; v?: Lane };
  const legs: Leg[] = [];
  for (let i = 0; i <= n; i++) {
    const ca = i ? route[i - 1] % COLS : 0, ra = i ? Math.floor(route[i - 1] / COLS) : -1;
    const cb = i < n ? route[i] % COLS : cols - 1, rb = i < n ? Math.floor(route[i] / COLS) : rows - 1;
    const xa = i ? slotX(i - 1) : l.entX, xb = i < n ? slotX(i) : l.exitX;
    const inner = wrap && i > 0 && i < n;
    const dirH = inner && Math.abs(cb - ca) > cols / 2 ? (cb > ca ? -1 : 1) : 0;
    const dirV = inner && Math.abs(rb - ra) > rows / 2 ? (rb > ra ? -1 : 1) : 0;
    const g: Leg = { xa, xb, ra, rb, vc: -1, dirH, dirV };
    if (ra !== rb) {
      let from: number, to: number;
      if (dirH) from = to = dirH > 0 ? cols : 0;
      else if (ca === cb) { from = ca; to = ca + 1; } else { from = Math.min(ca, cb) + 1; to = Math.max(ca, cb); }
      let best = Infinity;
      for (let v = from; v <= to; v++) {
        const k = crowd(V + v, HY(ra), HY(rb)) + crowd(ra, xa, VX(v)) * 0.6 + crowd(rb, VX(v), xb) * 0.6 + (v === to ? 0 : 0.01) + (v % cols ? 0 : 0.2);
        if (k < best) { best = k; g.vc = v; }
      }
      if (dirV) { g.v = alloc(V + g.vc, oy, oy + H); } else g.v = alloc(V + g.vc, HY(ra), HY(rb));
      g.h1 = alloc(ra, xa, VX(g.vc)); g.h2 = dirH ? alloc(rb, ox, ox + W) : alloc(rb, VX(g.vc), xb);
    } else g.h1 = dirH ? alloc(ra, ox, ox + W) : alloc(ra, xa, xb);
    legs.push(g);
  }
  const off = (key: number, lane?: Lane) => {
    if (!lane) return 0;
    let m = 0;
    for (const q of hall.get(key)!) m = Math.max(m, q.lane);
    return laneOffset(lane.lane) * Math.min(Math.max(3.4, C * 0.21), (C * 0.8) / Math.max(1, m));
  };

  const px: number[] = [], py: number[] = [], pBrk: number[] = [], pStart = [0];
  const ax: number[] = [], ay: number[] = [], aStart = [0], dur: number[] = [];
  const doorH = 1, feet = C * 0.3;
  for (let i = 0; i <= n; i++) {
    const g = legs[i], y1 = HY(g.ra) + off(g.ra, g.h1), y2 = g.h2 ? HY(g.rb) + off(g.rb, g.h2) : y1, vx = g.vc >= 0 ? VX(g.vc) + off(V + g.vc, g.v) : 0;
    const k: number[] = [];
    const across = (y: number, from: number, to: number) => {
      if (!g.dirH) k.push(to, y);
      else { k.push(g.dirH > 0 ? ox + W : ox, y, NAN, NAN, g.dirH > 0 ? ox : ox + W, y, to, y); }
      void from;
    };
    if (i) k.push(g.xa, y1);
    else k.push(g.xa, oy - l.wall - l.hf * 0.55, g.xa, y1);
    if (g.vc >= 0) {
      k.push(vx, y1);
      if (g.dirV) k.push(vx, g.dirV > 0 ? oy + H : oy, NAN, NAN, vx, g.dirV > 0 ? oy : oy + H);
      k.push(vx, y2);
      across(y2, vx, g.xb);
    } else across(y1, g.xa, g.xb);
    if (i === n) k.push(g.xb, oy + H + l.wall + l.E * 0.5);

    // Visitors: same lanes, feet slightly lower than the pen in the horizontal corridors.
    const fk = k.slice();
    for (let q = 1; q < fk.length; q += 2) fk[q] += feet;
    if (i === n) { const e = fk.length; fk[e - 1] = oy + H + l.wall + l.E * 0.72; fk.push(l.outX, fk[e - 1]); }
    const len = resample(fk, 3, Math.min(5, C * 0.3), ax, ay);
    aStart.push(ax.length);
    dur.push(Math.max(0.22, Math.min(0.85, len / (P * 4.6))) + (i === n ? 0.25 : 0));

    // Pen: a small hop up to the door at each stop.
    if (i < n) { k.push(g.xb, y2); k.push(g.xb, oy + C + Math.floor(route[i] / COLS) * P + R - doorH); }
    if (i) k.unshift(g.xa, oy + C + Math.floor(route[i - 1] / COLS) * P + R - doorH);
    resample(k, 3, Math.min(6, C * 0.34), px, py, pBrk);
    pStart.push(px.length);
  }

  // Shake: slow sideways drift plus a finer tremor, the way a hand draws a long line.
  const rnd = prng(route.reduce((a, t) => a * 31 + t, 7)), f1 = rnd() * 9, f2 = rnd() * 9, amp = Math.min(1.1, 0.35 + P / 140);
  const wx = Float32Array.from(px), wy = Float32Array.from(py);
  for (let i = 0; i < wx.length; i++) {
    wx[i] += (Math.sin(i * 0.17 + f1) * 0.6 + Math.sin(i * 0.61 + f2) * 0.4) * amp;
    wy[i] += (Math.sin(i * 0.15 + f2 + 2) * 0.6 + Math.sin(i * 0.53 + f1) * 0.4) * amp;
  }
  const br = badgeRadius(l), bx = new Float32Array(n), by = new Float32Array(n), sx = new Float32Array(n), sy = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = route[i], k = visits.get(t)!, x0 = ox + C + (t % COLS) * P, y0 = oy + C + Math.floor(t / COLS) * P;
    bx[i] = x0 + br * 0.42 + nth[i] * Math.min(br * 1.95, (R - br * 0.8) / Math.max(1, k - 1)); by[i] = y0 + br * 0.3;
    const e = aStart[i + 1] - 1;
    sx[i] = ax[e]; sy[i] = ay[e];
  }
  return {
    id, n, route: route.slice(), rows, px: wx, py: wy, pBrk: Uint8Array.from(pBrk), pStart: Int32Array.from(pStart),
    ax: Float32Array.from(ax), ay: Float32Array.from(ay), aStart: Int32Array.from(aStart), dur: Float32Array.from(dur),
    stopX: sx, stopY: sy, bx, by, br,
  };
}

/** Rounds the corners of a polyline (NaN pairs = jump) and appends evenly spaced points. Returns the length. */
function resample(k: number[], step: number, rad: number, ox: number[], oy: number[], brk?: number[]): number {
  let total = 0, start = true;
  const pts: number[] = [];
  const flush = () => {
    if (pts.length < 2) return;
    let carry = 0;
    const put = (x: number, y: number) => { ox.push(x); oy.push(y); brk?.push(start ? 1 : 0); start = false; };
    start = true;
    put(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) {
      const x0 = pts[i - 2], y0 = pts[i - 1], dx = pts[i] - x0, dy = pts[i + 1] - y0, d = Math.hypot(dx, dy);
      let s = step - carry;
      while (s <= d) { put(x0 + (dx * s) / d, y0 + (dy * s) / d); s += step; }
      carry = d - (s - step); total += d;
    }
    put(pts[pts.length - 2], pts[pts.length - 1]);
    pts.length = 0;
  };
  // Drop repeated points first, they would break the corners.
  const q: number[] = [];
  for (let i = 0; i < k.length; i += 2) {
    const e = q.length;
    if (e && Math.abs(q[e - 2] - k[i]) < 0.3 && Math.abs(q[e - 1] - k[i + 1]) < 0.3) continue;
    q.push(k[i], k[i + 1]);
  }
  for (let i = 0; i < q.length; i += 2) {
    const x = q[i], y = q[i + 1];
    if (Number.isNaN(x)) { flush(); continue; }
    const first = pts.length === 0, last = i + 2 >= q.length || Number.isNaN(q[i + 2]);
    if (first || last) { pts.push(x, y); continue; }
    const ax = q[i - 2] - x, ay = q[i - 1] - y, bx = q[i + 2] - x, by = q[i + 3] - y, la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    const r = Math.min(rad, la / 2, lb / 2), x1 = x + (ax / la) * r, y1 = y + (ay / la) * r, x2 = x + (bx / lb) * r, y2 = y + (by / lb) * r;
    for (let s = 0; s <= 4; s++) { const f = s / 4, g = 1 - f; pts.push(g * g * x1 + 2 * g * f * x + f * f * x2, g * g * y1 + 2 * g * f * y + f * f * y2); }
  }
  flush();
  return total;
}

/** The way people go, when nobody has drawn it: one pale line, like a groove worn into the floor. */
export function drawTrail(c: Ctx, l: Layout, p: Palette, g: Geo, upto: number): void {
  c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = p.blue; c.globalAlpha = 0.38; c.lineWidth = Math.max(1.3, l.lw * 0.9);
  c.beginPath();
  for (let i = 0, n = Math.min(g.px.length, upto); i < n; i++) if (g.pBrk[i]) c.moveTo(g.px[i], g.py[i]); else c.lineTo(g.px[i], g.py[i]);
  c.stroke(); c.globalAlpha = 1;
}

/** Draws the pen line up to point `upto`. Ink gets heavier, then red, as patience runs out. */
export function drawPen(c: Ctx, l: Layout, p: Palette, g: Geo, res: RouteResult | null, upto: number, exitLeg: boolean): void {
  c.lineCap = 'round'; c.lineJoin = 'round';
  const base = Math.max(1.5, l.lw * 1.12), max = res?.patienceMax || 1, crack = res ? res.crackAt : -1;
  for (let i = 0; i <= g.n; i++) {
    if (i === g.n && !exitLeg) break;
    const s = g.pStart[i], e = Math.min(g.pStart[i + 1], upto);
    if (s >= upto) break;
    const before = !res ? 1 : i ? (res.steps[i - 1]?.patience ?? 0) / max : 1, after = !res ? 1 : i < g.n ? (res.steps[i]?.patience ?? 0) / max : res.patienceLeft / max;
    const dead = crack >= 0 && i > crack;
    const parts = dead ? 1 : 4;
    for (let q = 0; q < parts; q++) {
      const a = s + Math.floor(((e - s) * q) / parts), b = s + Math.floor(((e - s) * (q + 1)) / parts);
      const f = before + (after - before) * ((q + 0.5) / parts), hot = !dead && f < 0.26;
      c.strokeStyle = dead ? p.blueSoft : hot ? p.red : p.blue;
      c.lineWidth = dead ? base * 0.7 : base * (1 + (1 - f) * 0.8);
      if (dead) c.setLineDash([base * 1.2, base * 3]);
      c.globalAlpha = dead ? 0.9 : 0.93;
      c.beginPath();
      for (let j = Math.max(s, a - 1); j < b; j++) if (g.pBrk[j] && j > s || j === Math.max(s, a - 1)) c.moveTo(g.px[j], g.py[j]); else c.lineTo(g.px[j], g.py[j]);
      c.stroke();
      // A second, thinner pass: the ball of the pen leaves a darker edge.
      if (!dead) {
        c.globalAlpha = 0.5; c.lineWidth *= 0.35; c.strokeStyle = p.dark ? p.paper : p.ink; c.globalAlpha = 0.28; c.stroke();
      }
      c.setLineDash([]);
    }
  }
  c.globalAlpha = 1;
}

export function drawBadge(c: Ctx, p: Palette, x: number, y: number, r: number, label: string, kind: number): void {
  // kind: 0 plain, 1 pays nothing, 2 pays more, 3 never reached, 4 already seen
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = kind === 1 ? p.paper : kind === 2 ? p.red : kind === 3 ? p.paper : p.blue; c.fill();
  c.lineWidth = Math.max(1, r * 0.17); c.strokeStyle = kind === 1 ? p.red : kind === 3 ? p.blueSoft : p.paper; c.stroke();
  c.fillStyle = kind === 1 ? p.red : kind === 3 ? p.blueSoft : p.paper;
  c.font = `700 ${r * (label.length > 1 ? 1.22 : 1.4)}px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillText(label, x, y + r * 0.45);
  if (kind === 1) { c.beginPath(); c.moveTo(x - r * 0.9, y + r * 0.7); c.lineTo(x + r * 0.9, y - r * 0.7); c.lineWidth = Math.max(1, r * 0.15); c.stroke(); }
}

export function drawBadges(c: Ctx, p: Palette, g: Geo, res: RouteResult | null, count: number): void {
  for (let i = 0; i < Math.min(g.n, count); i++) {
    const note = res?.steps[i]?.note, dead = !!res && res.crackAt >= 0 && i > res.crackAt;
    const kind = dead ? 3 : note === 'refused' || note === 'veto' || note === 'norme' ? 1 : note === 'doubled' || note === 'afterveto' ? 2 : note === 'dejavu' ? 4 : 0;
    drawBadge(c, p, g.bx[i], g.by[i], g.br, String(i + 1), kind);
  }
}

/** Where the plain visitor gives up. */
export function crackPoint(l: Layout, g: Geo, crackAt: number, out: { x: number; y: number }): void {
  if (crackAt >= g.n) { const m = (g.pStart[g.n] + g.pStart[g.n + 1]) >> 1; out.x = g.px[m]; out.y = g.py[m]; }
  else { out.x = g.stopX[crackAt]; out.y = l.oy + (Math.floor(g.route[crackAt] / COLS) + 1) * l.P + l.C * 0.35; }
}
export function drawCrack(c: Ctx, l: Layout, p: Palette, x: number, y: number): void {
  const r = Math.max(9, l.P * 0.17);
  scribble(c, x, y, r, 11, p.red, Math.max(1.4, l.lw * 0.95), 6);
  scribble(c, x + 1, y - 1, r * 0.7, 29, p.red, Math.max(1.2, l.lw * 0.8), 4);
  c.lineWidth = Math.max(1.5, l.lw); c.beginPath();
  for (let i = 0; i < 7; i++) { const a = -2.9 + i * 0.44; c.moveTo(x + Math.cos(a) * r * 1.45, y + Math.sin(a) * r * 1.25); c.lineTo(x + Math.cos(a) * r * 1.95, y + Math.sin(a) * r * 1.7); }
  c.stroke();
}
