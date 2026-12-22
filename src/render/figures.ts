import type { VisitorId } from '../core/types';
import { makeCanvas, type Ctx, type Palette } from './ink';

/** Small ink people, drawn once into an atlas. Feet at (0, 0), height 10 units, facing right. */
export const TYPES: VisitorId[] = ['usager', 'mamie', 'presse', 'etudiant', 'touriste', 'notaire', 'philosophe', 'fantome', 'alien', 'dieu', 'usager'];
/** The plain visitor comes in two outfits, otherwise the queue is a black smear. */
export const PLAIN2 = 10;
/** Postures: 0 upright, 1 tired, 2 broken, 3 furious. */
const POSES = 4, FRAMES = 4;
export const PILES = 12;
const TAU = Math.PI * 2;

export interface Atlas {
  people: HTMLCanvasElement; pile: HTMLCanvasElement;
  /** Cell size in device pixels and in CSS pixels. */
  cw: number; ch: number; w: number; h: number; pw: number; ph: number; pcw: number; pch: number;
  /** Feet position inside the cell, CSS pixels. */
  fx: number; fy: number;
}
export function buildAtlas(hf: number, dpr: number, p: Palette, types: boolean[], chapter: number): Atlas {
  const u = hf / 10, w = 15 * u, h = 15.5 * u, cw = Math.ceil(w * dpr), ch = Math.ceil(h * dpr);
  const [people, c] = makeCanvas(cw * FRAMES * 2, ch * TYPES.length * POSES);
  const fx = w / 2, fy = h - 1.2 * u;
  for (let t = 0; t < TYPES.length; t++) if (types[t]) for (let s = 0; s < POSES; s++) for (let f = 0; f < FRAMES; f++) for (let d = 0; d < 2; d++) {
    c.save(); c.beginPath(); c.rect((f + d * FRAMES) * cw, (t * POSES + s) * ch, cw, ch); c.clip();
    c.translate((f + d * FRAMES) * cw + fx * dpr, (t * POSES + s) * ch + fy * dpr); c.scale(u * dpr * (d ? -1 : 1), u * dpr);
    person(c, p, t, s, f, Math.max(0.75, 1.1 / u), chapter);
    c.restore();
  }
  const people2 = halo(people, p.paper, Math.max(1, dpr * 0.9));
  const pw = 6 * u, ph = 14 * u, pcw = Math.ceil(pw * dpr), pch = Math.ceil(ph * dpr), [pile, k] = makeCanvas(pcw * PILES, pch * 2);
  for (let i = 0; i < PILES; i++) for (let d = 0; d < 2; d++) {
    k.save(); k.translate(i * pcw + (pw / 2) * dpr, (d + 1) * pch - 1.2 * dpr); k.scale(u * dpr * (d ? -1 : 1), u * dpr);
    // Sheets stay at least two pixels thick, or the pile turns black on a phone.
    const th = Math.max(0.8, 2 / u), n = Math.max(1, Math.round(((i + 1) * 0.8) / th));
    k.fillStyle = p.dark ? '#F3EAD3' : '#FFFBF0'; k.strokeStyle = p.dark ? '#15181F' : p.ink; k.lineWidth = Math.max(0.42, 0.75 / u); k.lineJoin = 'round';
    for (let q = 0; q < n; q++) {
      const y = -q * th, o = Math.sin(q * 2.3 + i) * 0.45 + q * 0.03;
      k.beginPath(); k.moveTo(-2 + o, y); k.lineTo(2 + o, y); k.lineTo(2 + o, y - th); k.lineTo(-2 + o, y - th); k.closePath(); k.fill(); k.stroke();
    }
    k.restore();
  }
  return { people: people2, pile, cw, ch, w, h, pw, ph, pcw, pch, fx, fy };
}

/** Paper-coloured outline so that overlapping people stay readable. */
function halo(src: HTMLCanvasElement, color: string, r: number): HTMLCanvasElement {
  const [tint, a] = makeCanvas(src.width, src.height), [out, b] = makeCanvas(src.width, src.height);
  a.drawImage(src, 0, 0); a.globalCompositeOperation = 'source-in'; a.fillStyle = color; a.fillRect(0, 0, src.width, src.height);
  for (let i = 0; i < 8; i++) b.drawImage(tint, Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r);
  b.drawImage(src, 0, 0);
  return out;
}

/** Body height lost at each posture; the pile of paper follows. */
export const SAG = [0, 0.9, 2, 0.2];
/** Hands: where the pile rests, in units of a tenth of the height. */
export const HAND_X = 2.6, HAND_Y = 4;

function person(c: Ctx, p: Palette, t: number, pose: number, frame: number, lw: number, chapter: number): void {
  const mad = pose === 3, ink = mad ? p.red : p.ink, sag = SAG[pose], lean = [0.2, 0.9, 1.9, 0.6][pose];
  const st = frame === 0 ? 0 : Math.sin(((frame - 1) / 3) * TAU + 0.6), bob = Math.abs(st) * 0.35;
  c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  const hy = -8.1 + sag + bob, hx = lean, by = -6.3 + sag * 0.75 + bob, hip = -2.9 + sag * 0.2;
  const line = (...q: number[]) => { c.beginPath(); c.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) c.lineTo(q[i], q[i + 1]); c.stroke(); };
  const shape = (fill: string | null, ...q: number[]) => { c.beginPath(); c.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) c.lineTo(q[i], q[i + 1]); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } c.stroke(); };
  const dot = (x: number, y: number, r: number, fill: string | null) => { c.beginPath(); c.arc(x, y, r, 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } c.stroke(); };
  const id = TYPES[t];

  if (id === 'fantome') {
    const w = st * 0.5;
    c.beginPath(); c.moveTo(-2.4, -0.8 - w); c.quadraticCurveTo(-2.9, -9.6 + sag, 0.4 + lean * 0.6, -9.8 + sag); c.quadraticCurveTo(3.4 + lean * 0.4, -9.4 + sag, 2.7, -0.6 + w);
    c.lineTo(1.5, -1.9); c.lineTo(0.3, -0.5 - w); c.lineTo(-1, -1.9); c.closePath(); c.fillStyle = mad ? p.redSoft : p.room; c.fill(); c.stroke();
    c.fillStyle = ink; c.beginPath(); c.ellipse(0.4 + lean * 0.5, -7 + sag, 0.55, 0.9, 0, 0, TAU); c.ellipse(2 + lean * 0.4, -7 + sag, 0.55, 0.9, 0, 0, TAU); c.fill();
    return;
  }
  const robe = id === 'philosophe' || id === 'dieu', skirt = id === 'mamie';
  // Legs
  if (!robe) { c.lineWidth = lw * 1.25; line(-0.6, hip, -0.6 - st * 1.5, -0.1); line(0.6, hip, 0.6 + st * 1.5, -0.1); c.lineWidth = lw; }
  else { line(-0.8 - st * 0.8, -0.7, -0.4 - st * 0.8, 0); line(1 + st * 0.8, -0.7, 1.4 + st * 0.8, 0); }

  const alt = t === PLAIN2;
  const fill = mad ? p.red : alt || id === 'etudiant' || id === 'touriste' ? p.room : robe ? p.room : id === 'mamie' ? p.soft : p.ink;
  const wT = id === 'notaire' ? 2.1 : id === 'presse' ? 1.25 : 1.55, wB = robe ? 2.5 : skirt ? 2.7 : id === 'notaire' ? 2.5 : 1.35, yB = robe ? -0.7 : skirt ? -1.8 : hip + 0.2;
  // Backpack goes behind the body
  if (id === 'etudiant') shape(p.ink, -3.3, by + 0.5, -1.3, by + 0.2, -1.3, hip, -3.1, hip - 0.2);
  shape(fill, hx * 0.6 - wT, by, hx * 0.6 + wT, by, wB, yB, -wB, yB);
  if (id === 'touriste') { line(-1.2, by + 1.2, 1.2, by + 0.8); line(-1.3, by + 2.3, 1.3, by + 2); }
  if (id === 'presse' && !mad) { c.strokeStyle = p.red; line(hx * 0.6 + 0.5, by + 0.1, 0.7, hip - 0.6); c.strokeStyle = ink; }
  // Arms: holding the pile, or up in the air
  c.lineWidth = lw * 1.1;
  if (mad) { line(-1.2, by + 0.5, -3.2, by - 1.8 + st, -2.8, by - 3.6 + st); line(1.4, by + 0.5, 3.6, by - 1.8 - st, 3.3, by - 3.6 - st); }
  else line(hx * 0.6 + 0.2, by + 1, 1.6 + lean * 0.3, by + 2.4, HAND_X + lean * 0.3 + 1, -HAND_Y + sag * 0.7 + bob + 0.4);
  c.lineWidth = lw;
  // Head
  if (id === 'alien') {
    c.beginPath(); c.ellipse(hx, hy - 0.2, 2.1, 2.3, 0, 0, TAU); c.fillStyle = mad ? p.red : p.room; c.fill(); c.stroke();
    line(hx - 0.9, hy - 2.2, hx - 1.7, hy - 3.9); line(hx + 0.9, hy - 2.2, hx + 1.7, hy - 3.9); dot(hx - 1.7, hy - 4, 0.35, ink); dot(hx + 1.7, hy - 4, 0.35, ink);
    c.fillStyle = p.ink; c.beginPath(); c.ellipse(hx - 0.3, hy, 0.6, 0.95, 0.4, 0, TAU); c.ellipse(hx + 1.2, hy, 0.6, 0.95, -0.4, 0, TAU); c.fill();
    return;
  }
  const r = 1.55, face = mad ? p.red : alt ? p.room : id === 'usager' || id === 'presse' ? p.ink : p.room;
  dot(hx, hy, r, face);
  c.strokeStyle = ink;
  if (alt && !mad) { c.fillStyle = p.ink; c.beginPath(); c.arc(hx - 0.1, hy - 0.2, r + 0.1, 2.7, 5.9); c.closePath(); c.fill(); }
  // Everybody at the station wears the bubble; the local outfit is for the plain visitor.
  if (chapter === 5 && id !== 'usager') { c.beginPath(); c.arc(hx, hy - 0.2, 2.6, 0, TAU); c.stroke(); }
  const dress = () => {
    const tie = (color: string) => { c.strokeStyle = color; c.lineWidth = lw * 1.5; line(hx * 0.6 + 0.6, by + 0.2, hx * 0.6 + 0.7, by + 2.6); c.strokeStyle = ink; c.lineWidth = lw; };
    const cap = (color: string, r1: number, up: number) => { c.fillStyle = color; c.beginPath(); c.ellipse(hx - 0.1, hy - up, r1, 0.95, -0.12, 0, TAU); c.fill(); c.stroke(); };
    if (chapter === 0 && alt) cap(p.red, 1.9, 1.35); // beret
    if (chapter === 1) { c.strokeStyle = alt ? p.red : p.blue; c.lineWidth = lw * 2; line(hx - 1.2, by - 0.1, hx + 1.2, by + 0.1); line(hx - 1.1, by, hx - 2.2, by + 2.4); c.strokeStyle = ink; c.lineWidth = lw; } // scarf
    if (chapter === 2) { cap(p.ink, 1.6, 1.5); line(hx - 2.4, hy - 0.9, hx + 2.4, hy - 0.9); tie(p.red); } // bowler hat and tie
    if (chapter === 3) { c.strokeStyle = p.blue; c.lineWidth = lw * 1.7; c.beginPath(); c.arc(hx, hy, r + 0.55, Math.PI * 1.05, Math.PI * 1.95); c.stroke(); c.lineWidth = lw; dot(hx - 1.8, hy + 0.1, 0.6, p.blue); c.strokeStyle = ink; } // headset
    if (chapter === 4) { const u = -3; line(u, by + 1.5, u, hy - 3.2); c.fillStyle = alt ? p.red : p.blue; c.fillRect(u - 2.6, hy - 3.3, 2.6, 1.9); c.strokeRect(u - 2.6, hy - 3.3, 2.6, 1.9); line(-1, by + 1, u, by + 1.4); } // small flag
    if (chapter === 5) { c.beginPath(); c.arc(hx, hy - 0.2, 2.6, 0, TAU); c.stroke(); line(hx, hy - 2.8, hx, hy - 4); dot(hx, hy - 4.2, 0.4, p.red); } // bubble
    if (chapter === 6) { c.beginPath(); c.ellipse(hx, hy - 2.8, 1.9, 0.6, 0, 0, TAU); c.stroke(); shape(p.room, -1, by + 0.4, -4.2, by - 1.6, -3.5, by + 1.2, -1, by + 2.2); } // halo and wings
  };
  switch (id) {
    case 'mamie': dot(hx - 1.3, hy - 1.5, 0.95, p.soft); line(3.6, -4.4 + sag * 0.7, 4.6, 0); break;
    case 'presse': line(hx - 1.4, hy - 1.1, hx - 2.3, hy - 1.5); if (frame) line(-4.6, -5.2, -3.1, -5.2); if (frame) line(-5, -3.6, -3, -3.6); break;
    case 'etudiant': c.fillStyle = p.blue; c.beginPath(); c.arc(hx, hy - 0.3, r + 0.1, Math.PI, TAU); c.closePath(); c.fill(); c.stroke(); line(hx + 1.3, hy - 0.3, hx + 3, hy - 0.2); break;
    case 'touriste': line(hx - 3, hy - 0.9, hx + 3, hy - 0.9); c.fillStyle = p.red; c.beginPath(); c.arc(hx, hy - 0.9, 1.5, Math.PI, TAU); c.closePath(); c.fill(); c.stroke(); break;
    case 'notaire': shape(p.ink, hx - 1.3, hy - 1.2, hx + 1.3, hy - 1.2, hx + 1.2, hy - 4, hx - 1.2, hy - 4); line(hx - 2.3, hy - 1.2, hx + 2.3, hy - 1.2); break;
    case 'philosophe': shape(p.soft, hx - 0.7, hy + 0.7, hx + 1.7, hy + 0.5, hx + 0.9, hy + 3.6); break;
    case 'usager': dress(); break;
    case 'dieu': shape(p.room, hx - 0.9, hy + 0.7, hx + 1.7, hy + 0.5, hx + 0.7, hy + 4.4); c.strokeStyle = p.red; shape(null, hx - 2.8, hy + 1.5, hx, hy - 3.9, hx + 2.8, hy + 1.5); break;
  }
}

/** Index of the drawing cell column for a walking phase. */
export const FRAMES_OF = (phase: number) => 1 + (Math.floor(phase) % 3);

/** The inspector of simplification: bowler hat, briefcase, magnifying glass. Height about 10 units. */
export function drawInspector(c: Ctx, p: Palette, x: number, y: number, h: number, t: number, dir: number, lw: number): void {
  const u = h / 10, st = Math.sin(t * 13), bob = Math.abs(st) * 0.5;
  c.save(); c.translate(x, y); c.scale(u * dir, u);
  c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = p.ink; c.lineWidth = lw / u;
  const line = (...q: number[]) => { c.beginPath(); c.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) c.lineTo(q[i], q[i + 1]); c.stroke(); };
  c.lineWidth = (lw * 1.5) / u;
  line(-0.6, -3, -0.7 - st * 1.8, -0.1, -0.1 - st * 1.8, 0); line(0.6, -3, 0.7 + st * 1.8, -0.1, 1.4 + st * 1.8, 0);
  c.lineWidth = lw / u; c.translate(0, -bob);
  c.fillStyle = p.red; c.beginPath(); c.moveTo(-1.6, -7); c.lineTo(1.7, -7); c.lineTo(2.1, -2.2); c.lineTo(-2.2, -2.2); c.closePath(); c.fill(); c.stroke();
  line(0.2, -6.8, 0.2, -2.4);
  // Briefcase
  line(-1.2, -6, -3, -3.9); c.fillStyle = p.ink; c.fillRect(-5, -3.9, 4, 2.7); c.fillStyle = p.paper; c.fillRect(-3.4, -3, 0.9, 0.8);
  // Magnifying glass held out in front
  line(1.2, -6, 3.1, -5.2, 3.9, -6.2); c.beginPath(); c.arc(4.8, -7.3, 1.45, 0, TAU); c.fillStyle = p.room; c.fill(); c.stroke();
  c.fillStyle = p.room; c.beginPath(); c.arc(0.3, -8.5, 1.7, 0, TAU); c.fill(); c.stroke();
  line(0.8, -8, 1.9, -8.1); c.fillStyle = p.ink; c.beginPath(); c.arc(1.1, -8.8, 0.28, 0, TAU); c.fill();
  c.beginPath(); c.arc(0.2, -9.3, 1.75, Math.PI, TAU); c.closePath(); c.fill(); line(-2.4, -9.3, 2.8, -9.3);
  c.restore();
}

/** Wooden rubber stamp, rubber face at (x, y). `s` = width of the base. */
export function drawStamper(c: Ctx, p: Palette, x: number, y: number, s: number, squash: number, lw: number): void {
  c.save(); c.translate(x, y); c.scale(1 + squash * 0.16, 1 - squash * 0.2);
  const k = s / 10;
  c.strokeStyle = p.ink; c.lineWidth = lw; c.lineJoin = 'round'; c.lineCap = 'round';
  c.fillStyle = p.red; c.fillRect(-5 * k, -1 * k, 10 * k, 1 * k); c.strokeRect(-5 * k, -1 * k, 10 * k, 1 * k);
  c.fillStyle = p.floor; c.beginPath(); c.moveTo(-5.2 * k, -1 * k); c.lineTo(5.2 * k, -1 * k); c.lineTo(4.6 * k, -3.6 * k); c.lineTo(-4.6 * k, -3.6 * k); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = p.ink; c.beginPath(); c.moveTo(-1.5 * k, -3.6 * k); c.quadraticCurveTo(-0.6 * k, -5.4 * k, -1.6 * k, -7 * k); c.lineTo(1.6 * k, -7 * k); c.quadraticCurveTo(0.6 * k, -5.4 * k, 1.5 * k, -3.6 * k); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.arc(0, -8.7 * k, 2.5 * k, 0, TAU); c.fill(); c.stroke();
  c.strokeStyle = p.floor; c.lineWidth = lw * 0.8; c.beginPath(); c.arc(0, -8.7 * k, 1.5 * k, 3.4, 4.6); c.stroke();
  c.restore();
}

/** Ballpoint pen, tip at (x, y). */
export function drawBiro(c: Ctx, p: Palette, x: number, y: number, s: number, dry: boolean, lw: number): void {
  c.save(); c.translate(x, y); c.rotate(0.62); c.scale(s / 10, s / 10); c.lineWidth = (lw * 10) / s; c.lineJoin = 'round'; c.strokeStyle = p.ink;
  c.fillStyle = p.ink; c.beginPath(); c.moveTo(0, 0); c.lineTo(-0.45, -1.6); c.lineTo(0.45, -1.6); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = p.room; c.beginPath(); c.moveTo(-0.45, -1.6); c.lineTo(-1.15, -3.6); c.lineTo(-1.15, -11); c.lineTo(1.15, -11); c.lineTo(1.15, -3.6); c.lineTo(0.45, -1.6); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = dry ? p.faint : p.blue; c.fillRect(-0.3, dry ? -3.6 : -9.5, 0.6, dry ? 1.6 : 7.4);
  c.fillStyle = dry ? p.soft : p.blue; c.beginPath(); c.moveTo(-1.35, -10.4); c.lineTo(1.35, -10.4); c.lineTo(1.2, -14.4); c.lineTo(-1.2, -14.4); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(1.3, -14); c.lineTo(2.3, -13.8); c.lineTo(2.2, -9.6); c.stroke();
  c.restore();
}
