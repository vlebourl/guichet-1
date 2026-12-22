import type { Derived } from '../core/types';
import { FRAMES_OF, HAND_X, HAND_Y, PILES, PLAIN2, SAG, TYPES, type Atlas } from './figures';
import type { Ctx, Palette } from './ink';
import type { Layout } from './layout';
import type { Queue } from './plan';
import type { Geo } from './route';

export const MAX_AGENTS = 500;
const STEPS = 96, GEOS = 8;
const WALK = 0, STOP = 1, RAGE = 2, RUN = 3;
const WAIT = 0.2, RAGE_TIME = 0.42;

export interface CrowdEvents {
  stop(tile: number): void;
  paid(type: number): void;
  /** A visitor stamped by the player himself has gone through everything. */
  served(x: number, y: number): void;
  crack(x: number, y: number): void;
}

/** Visitors on the plan. Structure of arrays, no allocation while running. */
export class Crowd {
  n = 0; cap = MAX_AGENTS; silent = false;
  private type = new Uint8Array(MAX_AGENTS); private geo = new Uint8Array(MAX_AGENTS); private leg = new Int16Array(MAX_AGENTS);
  private f = new Float32Array(MAX_AGENTS); private st = new Uint8Array(MAX_AGENTS); private w = new Float32Array(MAX_AGENTS);
  private crackAt = new Int16Array(MAX_AGENTS); private jx = new Float32Array(MAX_AGENTS); private jy = new Float32Array(MAX_AGENTS);
  private ph = new Float32Array(MAX_AGENTS); private dir = new Int8Array(MAX_AGENTS); private sp = new Float32Array(MAX_AGENTS); private hurry = new Uint8Array(MAX_AGENTS);
  x = new Float32Array(MAX_AGENTS); y = new Float32Array(MAX_AGENTS);
  private order = new Uint16Array(MAX_AGENTS); private free = new Uint16Array(MAX_AGENTS); private nFree = MAX_AGENTS;
  private geos: (Geo | null)[] = Array(GEOS).fill(null); private cur = -1;
  private pose = new Uint8Array(TYPES.length * STEPS); private crackTab = new Int16Array(TYPES.length); private cum = new Float32Array(TYPES.length);
  private acc = 0; rate = 0;
  // Queue outside: ring buffer of types
  private qt = new Uint8Array(256); private qh = 0; qn = 0; private shift = 0; private qGrow = 0;

  constructor(private ev: CrowdEvents) { for (let i = 0; i < MAX_AGENTS; i++) this.free[i] = i; for (let i = 0; i < 256; i++) this.qt[i] = 0; }

  get geometry(): Geo | null { return this.cur < 0 ? null : this.geos[this.cur]; }
  setGeo(g: Geo | null): void {
    if (!g) { this.cur = -1; return; }
    this.cur = (this.cur + 1) % GEOS;
    if (this.geos[this.cur]) this.drop(this.cur);
    this.geos[this.cur] = g;
  }
  /** New building or new size: everybody out. */
  clear(): void { this.n = 0; this.nFree = MAX_AGENTS; for (let i = 0; i < MAX_AGENTS; i++) this.free[i] = i; this.geos.fill(null); this.cur = -1; this.acc = 0; }
  private drop(slot: number): void {
    let k = 0;
    for (let q = 0; q < this.n; q++) { const i = this.order[q]; if (this.geo[i] === slot) this.free[this.nFree++] = i; else this.order[k++] = i; }
    this.n = k;
  }
  setOutcomes(d: Derived): void {
    let sum = 0;
    this.cum.fill(0);
    for (const o of d.outcomes) {
      const t = TYPES.indexOf(o.id), r = o.result;
      this.crackTab[t] = r.crackAt; this.cum[t] = o.share;
      for (let i = 0; i < STEPS; i++) { const f = i ? (r.steps[Math.min(i, r.steps.length) - 1]?.patience ?? r.patienceMax) / r.patienceMax : 1; this.pose[t * STEPS + i] = f > 0.6 ? 0 : f > 0.27 ? 1 : 2; }
    }
    this.crackTab[PLAIN2] = this.crackTab[0]; this.pose.copyWithin(PLAIN2 * STEPS, 0, STEPS);
    for (let t = 0; t < TYPES.length; t++) { sum += this.cum[t]; this.cum[t] = sum; }
    // The people already queuing must exist in this chapter.
    for (let i = 0; i < 256; i++) { const t = this.qt[i] === PLAIN2 ? 0 : this.qt[i]; if ((t ? this.cum[t] - this.cum[t - 1] : this.cum[0]) <= 0) this.qt[i] = this.pick(); }
  }
  shuffleQueue(): void { for (let i = 0; i < 256; i++) this.qt[i] = this.pick(); }
  private pick(): number { const r = Math.random() * (this.cum[TYPES.length - 1] || 1); for (let t = 0; t < TYPES.length; t++) if (r < this.cum[t]) return t || (Math.random() < 0.45 ? PLAIN2 : 0); return 0; }

  /** The head of the queue goes through the whole building in under a second. */
  rush(l: Layout): void {
    const g = this.geometry;
    if (!g || !this.nFree) return;
    let trip = 0.01;
    for (let i = 0; i <= g.n; i++) trip += g.dur[i] + WAIT;
    this.spawn(l, Math.max(1.5, trip / 0.85));
  }
  private spawn(l: Layout, hurry = 0): void {
    if (!this.nFree) return;
    const i = this.free[--this.nFree], t = this.qt[this.qh];
    this.qt[this.qh] = this.pick(); this.qh = (this.qh + 1) & 255; this.shift = Math.min(3, this.shift + 1);
    this.order[this.n++] = i;
    this.type[i] = t; this.geo[i] = this.cur; this.leg[i] = 0; this.f[i] = 0; this.st[i] = WALK; this.crackAt[i] = this.crackTab[t];
    this.jx[i] = (Math.random() - 0.5) * l.C * 0.5; this.jy[i] = (Math.random() - 0.5) * l.C * 0.34; this.ph[i] = Math.random() * 3; this.dir[i] = 1; this.sp[i] = hurry || 0.9 + Math.random() * 0.2; this.hurry[i] = hurry ? 1 : 0;
    this.x[i] = l.entX; this.y[i] = l.oy;
  }

  update(l: Layout, dt: number, speed: number, rate: number, queue: number): void {
    const g0 = this.geometry;
    this.rate = rate;
    this.qGrow += dt * 14; if (this.qGrow >= 1) { this.qGrow = 0; if (this.qn < queue) this.qn++; else if (this.qn > queue + 1) this.qn--; }
    this.shift = Math.max(0, this.shift - dt * Math.max(9, rate * speed * 1.4));
    if (g0) {
      this.acc = Math.min(4, this.acc + rate * speed * dt);
      while (this.acc >= 1) { this.acc--; if (this.n < this.cap) this.spawn(l); }
    }
    const v = dt * speed;
    let k = 0;
    for (let q = 0; q < this.n; q++) {
      const i = this.order[q], g = this.geos[this.geo[i]];
      if (g && this.step(i, g, l, v, dt)) this.order[k++] = i; else this.free[this.nFree++] = i;
    }
    this.n = k;
    // Nearly sorted from the previous image: insertion sort is linear here.
    const o = this.order, y = this.y;
    for (let a = 1; a < k; a++) { const i = o[a], yi = y[i]; let b = a - 1; while (b >= 0 && y[o[b]] > yi) { o[b + 1] = o[b]; b--; } o[b + 1] = i; }
  }

  /** Moves one visitor; false when he has left. */
  private step(i: number, g: Geo, l: Layout, v: number, dt: number): boolean {
    const s = this.st[i];
    if (s === STOP) {
      this.w[i] -= this.hurry[i] ? v * this.sp[i] : v;
      if (this.w[i] <= 0) { this.leg[i]++; this.f[i] = 0; this.st[i] = WALK; }
      return true;
    }
    if (s === RAGE) {
      this.w[i] -= dt;
      if (this.w[i] <= 0) { this.st[i] = RUN; this.dir[i] = this.x[i] - l.ox < l.W / 2 ? -1 : 1; }
      return true;
    }
    if (s === RUN) {
      this.x[i] += this.dir[i] * l.P * 4.2 * dt; this.ph[i] += dt * 22;
      return this.x[i] > l.ox - l.wall - l.hf && this.x[i] < l.ox + l.W + l.wall + l.hf;
    }
    const leg = this.leg[i], a = g.aStart[leg], e = g.aStart[leg + 1] - 1, was = this.f[i];
    const f = Math.min(1, was + (v * this.sp[i]) / g.dur[leg]), p = a + f * (e - a), q = Math.min(e, p | 0), r = Math.min(e, q + 1), u = p - q;
    this.f[i] = f; this.ph[i] += v * 13;
    let x = g.ax[q] + (g.ax[r] - g.ax[q]) * u, y = g.ay[q] + (g.ay[r] - g.ay[q]) * u;
    // A jump across the plan (looped chapter): no sliding between the two walls.
    if (Math.abs(g.ax[r] - g.ax[q]) + Math.abs(g.ay[r] - g.ay[q]) > l.P) { x = g.ax[q]; y = g.ay[q]; }
    const nx = x + this.jx[i], d = nx - this.x[i];
    if (Math.abs(d) > 0.12) this.dir[i] = d > 0 ? 1 : -1;
    this.x[i] = nx; this.y[i] = y + this.jy[i];
    if (leg === g.n) {
      if (this.crackAt[i] === g.n && f > 0.5) { this.explode(i); return true; }
      if (was < 0.62 && f >= 0.62 && !this.silent) { if (this.hurry[i]) this.ev.served(this.x[i], this.y[i]); else this.ev.paid(this.type[i]); }
      return f < 1;
    }
    if (f >= 1) {
      if (!this.silent) this.ev.stop(g.route[leg]);
      if (this.crackAt[i] === leg) this.explode(i);
      else { this.st[i] = STOP; this.w[i] = WAIT * (0.7 + Math.random() * 0.6); }
    }
    return true;
  }
  private explode(i: number): void { this.st[i] = RAGE; this.w[i] = RAGE_TIME; if (!this.silent) this.ev.crack(this.x[i], this.y[i]); }

  drawQueue(c: Ctx, l: Layout, at: Atlas, q: Queue, t: number): void {
    const n = Math.min(this.qn, q.n - 1), k = l.hf / 10;
    for (let s = n - 1; s >= 0; s--) {
      const u = s + this.shift, a = Math.min(q.n - 1, u | 0), b = Math.min(q.n - 1, a + 1), f = u - (u | 0);
      const x = q.x[a] + (q.x[b] - q.x[a]) * f, y = q.y[a] + (q.y[b] - q.y[a]) * f, ty = this.qt[(this.qh + s) & 255];
      const moving = this.shift > 0.02, fr = moving ? FRAMES_OF(t * 13 + s) : 0, d = q.d[a] < 0 ? 1 : 0;
      const pose = Math.sin(t * 0.4 + s * 2.1) > 0.75 ? 1 : 0;
      c.drawImage(at.people, (fr + d * 4) * at.cw, (ty * 4 + pose) * at.ch, at.cw, at.ch, x - at.fx, y - at.fy, at.w, at.h);
      c.drawImage(at.pile, 0, d * at.pch, at.pcw, at.pch, x + (d ? -1 : 1) * HAND_X * k - at.pw / 2, y - HAND_Y * k - at.ph, at.pw, at.ph);
    }
  }
  draw(c: Ctx, l: Layout, at: Atlas, p: Palette, t: number, calm: boolean): void {
    const k = l.hf / 10, end = l.outX;
    for (let q = 0; q < this.n; q++) {
      const i = this.order[q], st = this.st[i], ty = this.type[i], leg = this.leg[i], d = this.dir[i] < 0 ? 1 : 0, sg = d ? -1 : 1;
      let x = this.x[i], y = this.y[i];
      if (st >= RAGE) {
        if (st === RAGE && !calm) { x += Math.sin(t * 70 + i) * 1.6; y -= Math.abs(Math.sin(t * 18 + i)) * l.hf * 0.28; }
        c.drawImage(at.people, (FRAMES_OF(this.ph[i] + t * 16) + d * 4) * at.cw, (ty * 4 + 3) * at.ch, at.cw, at.ch, x - at.fx, y - at.fy, at.w, at.h);
        c.strokeStyle = p.red; c.lineWidth = l.lw * 0.8; c.beginPath();
        const hy = y - l.hf * 1.15, r = l.hf * 0.3;
        for (let z = 0; z < 7; z++) { const a = z * 2.4 + Math.floor(t * 12 + i) * 0.9, m = r * (0.6 + 0.4 * Math.sin(z * 3 + i)); if (z) c.lineTo(x + Math.cos(a) * m * 1.3, hy + Math.sin(a) * m); else c.moveTo(x + Math.cos(a) * m, hy + Math.sin(a) * m); }
        c.stroke();
        continue;
      }
      const pose = this.pose[ty * STEPS + Math.min(STEPS - 1, leg + (st === STOP ? 1 : 0))], fr = st === STOP ? 0 : FRAMES_OF(this.ph[i]);
      const fade = leg === this.geos[this.geo[i]]!.n && x > end - l.hf * 1.6 ? Math.max(0, Math.min(1, (end - x) / (l.hf * 1.2) + 0.35)) : 1;
      if (fade < 1) c.globalAlpha = fade;
      c.drawImage(at.people, (fr + d * 4) * at.cw, (ty * 4 + pose) * at.ch, at.cw, at.ch, x - at.fx, y - at.fy, at.w, at.h);
      const pile = Math.min(PILES - 1, leg + (st === STOP ? 1 : 0));
      c.drawImage(at.pile, pile * at.pcw, d * at.pch, at.pcw, at.pch, x + sg * (HAND_X + pose * 0.4) * k - at.pw / 2, y - (HAND_Y - SAG[pose] * 0.7) * k - at.ph, at.pw, at.ph);
      if (fade < 1) c.globalAlpha = 1;
    }
  }
}
