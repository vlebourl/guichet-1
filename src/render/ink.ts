/** Palette and hand-drawn ink primitives shared by every drawing of the board. */
export type Ctx = CanvasRenderingContext2D;

export interface Palette {
  dark: boolean;
  paper: string; floor: string; room: string; ink: string; soft: string; faint: string;
  red: string; redSoft: string; blue: string; blueSoft: string;
}
export const LIGHT: Palette = {
  dark: false, paper: '#F3EAD3', floor: '#E6DABC', room: '#FAF4E4', ink: '#1D1B1A', soft: '#8A8271', faint: '#D3C6A5',
  red: '#C8281E', redSoft: '#E5A493', blue: '#2B4C8C', blueSoft: '#97A5BD',
};
export const DARK: Palette = {
  dark: true, paper: '#15181F', floor: '#1D222C', room: '#262C38', ink: '#F3EAD3', soft: '#8C8A84', faint: '#343B49',
  red: '#F2574A', redSoft: '#7C3A3A', blue: '#86A8EE', blueSoft: '#4A5D86',
};
export const SANS = '"Archivo Narrow", "Arial Narrow", sans-serif';
export const MONO = '"Courier Prime", "Courier New", monospace';

export function prng(seed: number): () => number {
  let s = seed | 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext('2d')!];
}

/** A slightly shaky pen. Units are those of the current transform. */
export class Ink {
  rnd: () => number;
  constructor(public c: Ctx, seed: number, public color: string, public lw: number, public wob: number) {
    this.rnd = prng(seed);
    c.lineCap = 'round'; c.lineJoin = 'round';
  }
  j(k = 1): number { return (this.rnd() - 0.5) * 2 * this.wob * k; }
  /** Finishes the current path: optional flat fill, then the ink stroke. w = 0 means no stroke. */
  done(fill?: string | null, w = 1, color = this.color): this {
    const c = this.c;
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (w > 0) { c.strokeStyle = color; c.lineWidth = this.lw * w; c.stroke(); }
    return this;
  }
  path(p: number[], close = false): this {
    const c = this.c;
    c.beginPath();
    const x0 = p[0] + this.j(), y0 = p[1] + this.j();
    c.moveTo(x0, y0);
    let x = x0, y = y0;
    const n = p.length / 2;
    for (let i = 1; i <= (close ? n : n - 1); i++) {
      const last = i === n;
      const nx = last ? x0 : p[i * 2] + this.j(), ny = last ? y0 : p[i * 2 + 1] + this.j();
      c.quadraticCurveTo((x + nx) / 2 + this.j(1.3), (y + ny) / 2 + this.j(1.3), nx, ny);
      x = nx; y = ny;
    }
    if (close) c.closePath();
    return this;
  }
  line(...p: number[]): this { return this.path(p).done(); }
  poly(p: number[], fill?: string | null, w = 1, color?: string): this { return this.path(p, true).done(fill, w, color); }
  rect(x: number, y: number, w: number, h: number, fill?: string | null, lw = 1, color?: string): this {
    return this.poly([x, y, x + w, y, x + w, y + h, x, y + h], fill, lw, color);
  }
  oval(x: number, y: number, rx: number, ry: number, fill?: string | null, w = 1, color?: string): this {
    const c = this.c, n = 8, a0 = this.rnd() * 6;
    c.beginPath();
    // Hand-drawn ellipse: overshoots a little where the pen closes the loop.
    for (let i = 0; i <= n; i++) {
      const a = a0 + (i / n) * (Math.PI * 2), k = 1 / Math.cos(Math.PI / n), m = a - Math.PI / n;
      const px = x + Math.cos(a) * rx + this.j(0.6), py = y + Math.sin(a) * ry + this.j(0.6);
      if (!i) c.moveTo(px, py); else c.quadraticCurveTo(x + Math.cos(m) * rx * k, y + Math.sin(m) * ry * k, px, py);
    }
    return this.done(fill, w, color);
  }
  /** Smooth curve through points. */
  curve(p: number[], w = 1, color?: string, fill?: string | null): this {
    const c = this.c, n = p.length / 2;
    c.beginPath(); c.moveTo(p[0], p[1]);
    for (let i = 0; i < n - 1; i++) {
      const a = Math.max(0, i - 1) * 2, b = i * 2, d = (i + 1) * 2, e = Math.min(n - 1, i + 2) * 2;
      c.bezierCurveTo(
        p[b] + (p[d] - p[a]) / 6 + this.j(0.5), p[b + 1] + (p[d + 1] - p[a + 1]) / 6 + this.j(0.5),
        p[d] - (p[e] - p[b]) / 6, p[d + 1] - (p[e + 1] - p[b + 1]) / 6, p[d], p[d + 1]);
    }
    return this.done(fill, w, color);
  }
  /** Diagonal hatching clipped to a rectangle. */
  hatch(x: number, y: number, w: number, h: number, gap: number, lw = 0.6, color = this.color, dir = 1): this {
    const c = this.c;
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.strokeStyle = color; c.lineWidth = this.lw * lw; c.beginPath();
    for (let d = -h; d < w; d += gap) {
      const o = this.j(0.8);
      if (dir > 0) { c.moveTo(x + d + o, y + h); c.lineTo(x + d + h + o + this.j(), y); }
      else { c.moveTo(x + d + o, y); c.lineTo(x + d + h + o + this.j(), y + h); }
    }
    c.stroke(); c.restore();
    return this;
  }
  text(s: string, x: number, y: number, size: number, color = this.color, font = SANS, weight = 700, align: CanvasTextAlign = 'center'): this {
    const c = this.c;
    c.font = `${weight} ${size}px ${font}`; c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillStyle = color;
    c.fillText(s, x, y);
    return this;
  }
}

/** Red (or any colour) scribble, the sign that somebody gave up. */
export function scribble(c: Ctx, x: number, y: number, r: number, seed: number, color: string, lw: number, turns = 5): void {
  const rnd = prng(seed);
  c.strokeStyle = color; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath();
  const n = turns * 7;
  for (let i = 0; i <= n; i++) {
    const a = i * 0.93 + rnd() * 0.5, k = r * (0.45 + 0.55 * rnd());
    const px = x + Math.cos(a) * k * 1.15, py = y + Math.sin(a) * k * 0.8;
    if (!i) c.moveTo(px, py);
    else { const b = a - 0.46; c.quadraticCurveTo(x + Math.cos(b) * k * 1.5, y + Math.sin(b) * k * 1.05, px, py); }
  }
  c.stroke();
}
