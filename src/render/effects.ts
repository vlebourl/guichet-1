import { MONO, SANS, makeCanvas, prng, scribble, type Ctx, type Palette } from './ink';
import type { Layout } from './layout';
import { drawStamper } from './figures';

const PAPERS = 260;
interface Fly { on: boolean; x: number; y: number; t: number; text: string; red: boolean; size: number }
interface Mark { on: boolean; cv: HTMLCanvasElement | null; x: number; y: number; rot: number; t: number; life: number }
interface Slam { on: boolean; x: number; y: number; t: number; s: number; word: string; tile: number }
interface Spot { on: boolean; x: number; y: number; t: number; v: number }

/** Pooled visual effects: nothing here allocates once the pools and the stamp images exist. */
export class Effects {
  private x = new Float32Array(PAPERS); private y = new Float32Array(PAPERS); private vx = new Float32Array(PAPERS); private vy = new Float32Array(PAPERS);
  private a = new Float32Array(PAPERS); private va = new Float32Array(PAPERS); private life = new Float32Array(PAPERS); private next = 0;
  private flies: Fly[] = Array.from({ length: 26 }, () => ({ on: false, x: 0, y: 0, t: 0, text: '', red: false, size: 14 }));
  private marks: Mark[] = Array.from({ length: 18 }, () => ({ on: false, cv: null, x: 0, y: 0, rot: 0, t: 0, life: 1.4 }));
  private slams: Slam[] = Array.from({ length: 6 }, () => ({ on: false, x: 0, y: 0, t: 0, s: 0, word: '', tile: -1 }));
  private spots: Spot[] = Array.from({ length: 24 }, () => ({ on: false, x: 0, y: 0, t: 0, v: 0 }));
  private scrib: HTMLCanvasElement[] = []; private sheet: HTMLCanvasElement | null = null;
  private stamps = new Map<string, HTMLCanvasElement>();
  private big: { cv: HTMLCanvasElement; t: number; hit: boolean } | null = null;
  private waiting: string[] = [];
  shake = 0; calm = false;
  /** Camera of the moment: scale, then shift in CSS pixels. */
  z = 1; tx = 0; ty = 0;
  /** Called when a giant stamp touches the paper. */
  onHit: (tile: number) => void = () => {};
  onBig: () => void = () => {};
  l!: Layout; p!: Palette;

  setup(l: Layout, p: Palette): void {
    this.l = l; this.p = p; this.stamps.clear();
    this.scrib = [];
    const r = l.hf * 0.85;
    for (let i = 0; i < 4; i++) {
      const [cv, c] = makeCanvas(r * 3 * l.dpr, r * 3 * l.dpr);
      c.scale(l.dpr, l.dpr); scribble(c, r * 1.5, r * 1.5, r, 5 + i * 17, p.red, Math.max(1.1, l.lw * 0.75), 4);
      this.scrib.push(cv);
    }
    const s = Math.max(5, l.hf * 0.42), [sh, k] = makeCanvas((s + 2) * l.dpr, (s * 1.3 + 2) * l.dpr);
    k.scale(l.dpr, l.dpr); k.fillStyle = p.dark ? p.ink : '#FFFBF0'; k.strokeStyle = p.dark ? p.paper : p.ink; k.lineWidth = 1;
    k.fillRect(1, 1, s, s * 1.3); k.strokeRect(1, 1, s, s * 1.3);
    k.lineWidth = 0.7; k.beginPath(); for (let i = 1; i < 4; i++) { k.moveTo(2.2, 1 + i * s * 0.32); k.lineTo(s - 0.4, 1 + i * s * 0.32); } k.stroke();
    this.sheet = sh;
  }

  papers(x: number, y: number, n: number, force = 1): void {
    if (this.calm) return;
    const f = this.l.P * force;
    for (let i = 0; i < n; i++) {
      const q = this.next = (this.next + 1) % PAPERS, a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = f * (1.5 + Math.random() * 2.4);
      this.x[q] = x; this.y[q] = y; this.vx[q] = Math.cos(a) * v; this.vy[q] = Math.sin(a) * v; this.a[q] = Math.random() * 6; this.va[q] = (Math.random() - 0.5) * 14; this.life[q] = 0.9 + Math.random() * 0.8;
    }
  }
  fly(x: number, y: number, text: string, red: boolean, size: number): void {
    let b = this.flies[0];
    for (const f of this.flies) { if (!f.on) { b = f; break; } if (f.t > b.t) b = f; }
    b.on = true; b.x = x; b.y = y; b.t = 0; b.text = text.replace(/\u00a0/g, '\u202f'); b.red = red; b.size = size;
  }
  spot(x: number, y: number): void {
    let b = this.spots[0];
    for (const s of this.spots) { if (!s.on) { b = s; break; } if (s.t > b.t) b = s; }
    b.on = true; b.x = x; b.y = y; b.t = 0; b.v = (Math.random() * 4) | 0;
  }
  slam(x: number, y: number, s: number, word: string, tile: number): void {
    let b = this.slams[0];
    for (const q of this.slams) { if (!q.on) { b = q; break; } if (q.t > b.t) b = q; }
    if (b.on && b.t < FALL) this.land(b);
    b.on = true; b.x = x; b.y = y; b.t = 0; b.s = s; b.word = word; b.tile = tile;
  }
  private land(s: Slam): void {
    this.mark(s.word, s.x, s.y, s.s * 1.32);
    this.shake = Math.max(this.shake, 0.16); this.onHit(s.tile);
  }
  mark(word: string, x: number, y: number, width: number): void {
    let b = this.marks[0];
    for (const m of this.marks) { if (!m.on) { b = m; break; } if (m.t > b.t) b = m; }
    b.on = true; b.x = x; b.y = y; b.t = 0; b.rot = -0.2 + (Math.random() - 0.5) * 0.34; b.cv = this.stamp(word, width);
  }
  /** Rubber-stamp image: double frame, capitals, missing ink. */
  private stamp(word: string, width: number): HTMLCanvasElement {
    const key = word + '|' + Math.round(width);
    let cv = this.stamps.get(key);
    if (!cv) { if (this.stamps.size > 40) this.stamps.clear(); cv = imprint([word], width, width * 0.55, this.l.dpr, this.p.red, this.p.room, 0.55); this.stamps.set(key, cv); }
    return cv;
  }
  /** Sums from the previous game must not float over the new one. */
  clear(): void { for (const f of this.flies) f.on = false; for (const m of this.marks) m.on = false; }
  celebrate(text: string): void {
    if (this.big) { if (this.waiting.length < 3) this.waiting.push(text); return; }
    const W = Math.min(this.l.w * 0.92, 720), words = text.toUpperCase().split(/\s+/), lines: string[] = [];
    const target = Math.max(9, Math.sqrt(text.length * 2.6));
    for (const w of words) { const e = lines.length - 1; if (e >= 0 && (lines[e] + ' ' + w).length <= target) lines[e] += ' ' + w; else lines.push(w); }
    this.big = { cv: imprint(lines, W, Math.max(this.l.H * 0.6, this.l.h * 0.4), this.l.dpr, this.p.red, this.p.paper), t: 0, hit: false };
  }

  update(dt: number): void {
    this.shake = Math.max(0, this.shake - dt);
    const g = this.l.P * 5.5;
    for (let i = 0; i < PAPERS; i++) if (this.life[i] > 0) {
      this.life[i] -= dt; this.vy[i] += g * dt; const k = 1 - 2.2 * dt; this.vx[i] *= k; if (this.vy[i] > 0) this.vy[i] *= 1 - 3.4 * dt;
      this.x[i] += (this.vx[i] + Math.sin(this.life[i] * 9 + i) * this.l.P * 0.35) * dt; this.y[i] += this.vy[i] * dt; this.a[i] += this.va[i] * dt;
    }
    for (const f of this.flies) if (f.on && (f.t += dt) > 1.15) f.on = false;
    for (const m of this.marks) if (m.on && (m.t += dt) > m.life) m.on = false;
    for (const s of this.spots) if (s.on && (s.t += dt) > 0.9) s.on = false;
    for (const s of this.slams) if (s.on) { const was = s.t; s.t += dt; if (was < FALL && s.t >= FALL) this.land(s); if (s.t > 0.36) s.on = false; }
    const b = this.big;
    if (b) {
      b.t += dt;
      if (!b.hit && b.t >= 0.15) { b.hit = true; this.shake = 0.3; this.onBig(); const l = this.l; for (let i = 0; i < 9; i++) this.papers(l.ox + (l.W * (i + 0.5)) / 9, l.oy + l.H * (0.3 + Math.random() * 0.4), 5, 1.2); }
      if (b.t > 2.7) { this.big = null; const n = this.waiting.shift(); if (n) this.celebrate(n); }
    }
  }
  drawUnder(c: Ctx): void {
    const k = 1 / this.l.dpr;
    for (const s of this.spots) if (s.on) { const cv = this.scrib[s.v]; c.globalAlpha = Math.min(1, (0.9 - s.t) * 2.5); c.drawImage(cv, s.x - (cv.width * k) / 2, s.y - (cv.height * k) / 2, cv.width * k, cv.height * k); }
    c.globalAlpha = 1;
  }
  draw(c: Ctx): void {
    const l = this.l, p = this.p, k = 1 / l.dpr, d = l.dpr, { z, tx, ty } = this;
    for (const m of this.marks) if (m.on && m.cv) {
      c.save(); c.translate(m.x, m.y); c.rotate(m.rot); c.globalAlpha = Math.min(1, (m.life - m.t) * 1.8);
      const w = m.cv.width * k, h = m.cv.height * k; c.drawImage(m.cv, -w / 2, -h / 2, w, h); c.restore();
    }
    const sh = this.sheet;
    if (sh && !this.calm) {
      const w = sh.width, h = sh.height;
      for (let i = 0; i < PAPERS; i++) if (this.life[i] > 0) {
        const co = Math.cos(this.a[i]), si = Math.sin(this.a[i]), f = 0.35 + 0.65 * Math.abs(Math.cos(this.a[i] * 0.7 + i));
        c.setTransform(co * z, si * z, -si * f * z, co * f * z, (this.x[i] * z + tx) * d, (this.y[i] * z + ty) * d); c.globalAlpha = Math.min(1, this.life[i] * 3);
        c.drawImage(sh, -w / 2, -h / 2);
      }
      c.setTransform(d * z, 0, 0, d * z, tx * d, ty * d); c.globalAlpha = 1;
    }
    for (const s of this.slams) if (s.on) {
      const f = s.t / FALL;
      if (f < 1) {
        const e = f * f;
        c.globalAlpha = 0.25 * e; c.fillStyle = p.ink; c.beginPath(); c.ellipse(s.x, s.y + s.s * 0.1, s.s * (0.9 - 0.35 * e), s.s * 0.18, 0, 0, 7); c.fill();
        c.globalAlpha = 1; drawStamper(c, p, s.x + (1 - e) * s.s * 0.2, s.y + s.s * 0.12 - (1 - e) * l.P * 1.1, s.s * (1.45 - 0.45 * e), 0, l.lw);
      } else {
        const u = (s.t - FALL) / 0.29, q = Math.max(0, 1 - u * 3.2), up = Math.max(0, u - 0.3) / 0.7;
        c.globalAlpha = 1 - up; drawStamper(c, p, s.x, s.y + s.s * 0.12 - up * up * l.P * 1.2, s.s * (1 + up * 0.3), q, l.lw);
      }
      c.globalAlpha = 1;
    }
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round'; c.wordSpacing = '-0.3em';
    for (const f of this.flies) if (f.on) {
      const u = f.t / 1.15, e = 1 - (1 - u) * (1 - u), s = f.size * (u < 0.1 ? 0.7 + u * 4 : 1.1 - Math.min(0.1, (u - 0.1) * 0.8));
      c.globalAlpha = Math.min(1, (1 - u) * 2.6); c.font = `700 ${s.toFixed(1)}px ${MONO}`;
      const y = f.y - e * l.P * 0.62; c.strokeStyle = p.paper; c.lineWidth = s * 0.28; c.strokeText(f.text, f.x, y); c.fillStyle = f.red ? p.red : p.ink; c.fillText(f.text, f.x, y);
    }
    c.globalAlpha = 1; c.wordSpacing = '0px';
    const b = this.big;
    if (b) {
      const e = Math.min(1, b.t / 0.15), z = this.calm ? 1 : 1 + (1 - e * e) * 1.7 - (b.t > 0.15 ? Math.max(0, 0.06 - (b.t - 0.15) * 0.5) : 0);
      const w = b.cv.width * k * z, h = b.cv.height * k * z;
      c.save(); c.translate(l.ox + l.W / 2, l.oy + l.H / 2); c.rotate(-0.14); c.globalAlpha = Math.min(1, 0.15 + e * 0.85, (2.7 - b.t) * 2.2);
      c.drawImage(b.cv, -w / 2, -h / 2, w, h); c.restore();
    }
  }
}
const FALL = 0.075;

/** Rubber-stamp image: double frame, capitals, missing ink. */
export function imprint(lines: string[], maxW: number, maxH: number, dpr: number, color: string, under: string, veil = 0.9): HTMLCanvasElement {
  const [, m] = makeCanvas(1, 1);
  m.font = `700 100px ${SANS}`;
  let tw = 0;
  for (const s of lines) tw = Math.max(tw, m.measureText(s).width * 1.04);
  const size = Math.min((maxW * 0.82) / tw * 100, (maxH * 0.72) / lines.length), pad = size * 0.32, w = (tw * size) / 100 + pad * 2, h = size * (lines.length * 1.02 - 0.1) + pad * 1.6;
  const [cv, c] = makeCanvas((w + 4) * dpr, (h + 4) * dpr), rnd = prng(lines[0].length * 31 + lines[0].charCodeAt(0));
  c.scale(dpr, dpr); c.translate(2, 2);
  c.fillStyle = under; c.globalAlpha = veil; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
  // Ink goes on its own layer so that the wear does not pierce the paper under it.
  const [ik, i] = makeCanvas(cv.width, cv.height);
  i.scale(dpr, dpr); i.translate(2, 2);
  i.strokeStyle = i.fillStyle = color; i.lineJoin = 'round'; i.lineWidth = Math.max(1.5, size * 0.085);
  i.strokeRect(i.lineWidth / 2, i.lineWidth / 2, w - i.lineWidth, h - i.lineWidth);
  const o = i.lineWidth * 1.9; i.lineWidth *= 0.4; i.strokeRect(o, o, w - 2 * o, h - 2 * o);
  i.font = `700 ${size}px ${SANS}`; i.textAlign = 'center'; i.textBaseline = 'alphabetic';
  lines.forEach((s, n) => i.fillText(s, w / 2, pad * 0.8 + size * (0.8 + n * 1.02), w - pad * 1.4));
  i.globalCompositeOperation = 'destination-out';
  for (let n = 0, N = Math.min(900, w * h * 0.07); n < N; n++) { i.globalAlpha = 0.35 + rnd() * 0.6; const r = size * 0.028 * (0.3 + rnd()); i.beginPath(); i.arc(rnd() * w, rnd() * h, r, 0, 7); i.fill(); }
  i.lineWidth = Math.max(0.6, size * 0.03);
  for (let n = 0; n < 9; n++) { i.globalAlpha = 0.5; const x = rnd() * w, y = rnd() * h; i.beginPath(); i.moveTo(x, y); i.lineTo(x + (rnd() - 0.3) * w * 0.3, y + (rnd() - 0.5) * h * 0.25); i.stroke(); }
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 0.93; c.drawImage(ik, 0, 0);
  return cv;
}
