import { SANS, type Ctx, type Palette } from './ink';
import type { Layout } from './layout';

/** Paper speech bubble over (x, top), or under what speaks, `body` tall, when the ceiling is too close. */
export function drawBubble(c: Ctx, l: Layout, p: Palette, text: string, x: number, top: number, body: number, color: string): void {
  const f = Math.max(15, Math.min(22, l.hf * 0.8));
  c.font = `700 ${f}px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
  const w = c.measureText(text).width + f * 1.1, h = f * 1.7, up = top - h - f * 0.7 > 2, tip = up ? top - 2 : top + body + 2, y = up ? tip - f * 0.6 - h : tip + f * 0.6;
  const a = Math.max(4, Math.min(l.w - w - 4, x - w / 2)), at = Math.max(a + f, Math.min(a + w - f, x)), edge = up ? y + h : y;
  c.beginPath(); c.moveTo(at - f * 0.4, edge); c.lineTo(x, tip); c.lineTo(at + f * 0.4, edge);
  if (up) { c.lineTo(a + w, y + h); c.lineTo(a + w, y); c.lineTo(a, y); c.lineTo(a, y + h); } else { c.lineTo(a + w, y); c.lineTo(a + w, y + h); c.lineTo(a, y + h); c.lineTo(a, y); }
  c.closePath(); c.fillStyle = p.room; c.fill(); c.strokeStyle = color; c.lineWidth = l.lw * 1.4; c.stroke();
  c.fillStyle = color; c.fillText(text, a + w / 2, y + f * 1.2);
}
