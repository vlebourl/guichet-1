import type { Ctx, Palette } from './ink';
import type { Layout } from './layout';
import { drawBubble } from './bubble';
import { drawInspector } from './figures';

const CROSS_SECONDS = 8;
/** The simplification inspector walks through the corridors, from one side wall to the other. */
export class Inspector {
  on = false; x = 0; y = 0; h = 30;
  private t = 0; private len = 0; private dir = 1; private caught = -1;
  private px = new Float32Array(6); private py = new Float32Array(6); private n = 0;

  /** What his speech bubble says, if anything. */
  private say = '';
  start(l: Layout, say = ''): boolean {
    if (this.on) return false;
    this.say = say;
    const right = Math.random() < 0.5, r1 = Math.floor(Math.random() * l.rows), r2 = l.rows > 1 ? (r1 + 1 + Math.floor(Math.random() * (l.rows - 1))) % l.rows : r1;
    const v = l.cols > 3 ? 2 + Math.floor(Math.random() * 2) : 1, H = (r: number) => l.oy + l.C * 0.85 + (r + 1) * l.P, a = l.ox - l.wall - l.hf * 1.5, b = l.ox + l.W + l.wall + l.hf * 1.5;
    this.h = Math.max(31, Math.min(64, l.hf * 1.85)); this.n = 4; this.t = 0; this.caught = -1; this.on = true;
    this.px[0] = right ? a : b; this.px[1] = this.px[2] = l.ox + l.C / 2 + v * l.P; this.px[3] = right ? b : a;
    this.py[0] = this.py[1] = H(r1); this.py[2] = this.py[3] = H(r2);
    this.len = 0;
    for (let i = 1; i < this.n; i++) this.len += Math.hypot(this.px[i] - this.px[i - 1], this.py[i] - this.py[i - 1]);
    this.move();
    return true;
  }
  stop(): void { this.on = false; }
  private move(): void {
    let s = Math.min(1, this.t / CROSS_SECONDS) * this.len;
    for (let i = 1; i < this.n; i++) {
      const dx = this.px[i] - this.px[i - 1], dy = this.py[i] - this.py[i - 1], d = Math.hypot(dx, dy);
      if (s <= d || i === this.n - 1) { const f = d ? s / d : 0; this.x = this.px[i - 1] + dx * f; this.y = this.py[i - 1] + dy * f; if (Math.abs(dx) > 1) this.dir = dx > 0 ? 1 : -1; return; }
      s -= d;
    }
  }
  /** Touch target of at least 56 px across. */
  hit(x: number, y: number): boolean {
    if (!this.on || this.caught >= 0) return false;
    const r = Math.max(30, this.h * 0.8), dx = x - this.x, dy = y - (this.y - this.h * 0.5);
    return dx * dx + dy * dy < r * r;
  }
  grab(): void { this.caught = 0; }
  /** True when he has just got away. */
  update(dt: number): boolean {
    if (!this.on) return false;
    if (this.caught >= 0) { this.caught += dt; if (this.caught > 0.55) this.on = false; return false; }
    this.t += dt; this.move();
    if (this.t >= CROSS_SECONDS) this.on = false;
    return !this.on;
  }
  draw(c: Ctx, l: Layout, p: Palette, t: number, calm: boolean): void {
    if (!this.on) return;
    const h = this.h, cy = this.y - h * 0.5;
    if (this.caught >= 0) {
      const u = this.caught / 0.55;
      c.save(); c.translate(this.x, cy - u * h * 1.4); if (!calm) c.rotate(u * 9 * this.dir); c.scale(1 - u * 0.8, 1 - u * 0.8); c.globalAlpha = 1 - u;
      drawInspector(c, p, 0, h * 0.5, h, t, this.dir, l.lw); c.restore();
      return;
    }
    // Clean disc behind him, dashed red ring turning: he is a target.
    const r = h * 0.78 + (calm ? 0 : Math.sin(t * 6) * 1.5);
    c.globalAlpha = 0.86; c.fillStyle = p.paper; c.beginPath(); c.arc(this.x, cy, r, 0, 7); c.fill(); c.globalAlpha = 1;
    c.strokeStyle = p.red; c.lineWidth = l.lw * 1.35; c.setLineDash([r * 0.32, r * 0.2]); c.lineDashOffset = -t * 22; c.beginPath(); c.arc(this.x, cy, r, 0, 7); c.stroke(); c.setLineDash([]);
    drawInspector(c, p, this.x, this.y + h * 0.04, h, t, this.dir, l.lw);
    if (this.say) drawBubble(c, l, p, this.say, this.x, cy - r, h * 1.6, p.red);
  }
}
