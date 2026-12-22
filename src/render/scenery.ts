/** What makes each of the seven posts recognisable at first sight: sky, walls, floor, furniture, barriers and sign. Same four inks everywhere. */
import { DARK, LIGHT, MONO, SANS, prng, type Ctx, type Ink, type Palette } from './ink';
import type { Layout } from './layout';

/** The last office stands before there was light: always the carbon paper. */
export const paletteOf = (chapter: number, dark: boolean): Palette => (dark || chapter === 6 ? DARK : LIGHT);
/** Colour outside the building. Space is ink on cream paper, paper on carbon. */
const skyOf = (chapter: number, p: Palette) => (chapter === 5 && !p.dark ? p.ink : p.paper);

const TAU = Math.PI * 2;
const star = (c: Ctx, x: number, y: number, r: number, turn = 0) => {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + turn + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  c.closePath();
};
const sparkle = (c: Ctx, x: number, y: number, r: number) => {
  c.beginPath(); c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r); c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r); c.fill();
};
/** Ring of twelve stars. */
const twelve = (c: Ctx, x: number, y: number, r: number, s: number, color: string) => { c.fillStyle = color; for (let i = 0; i < 12; i++) { star(c, x + Math.sin((i * TAU) / 12) * r, y - Math.cos((i * TAU) / 12) * r, s); c.fill(); } };
/** Globe seen from the front: rim, parallels, meridians. */
const globe = (c: Ctx, x: number, y: number, r: number) => {
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  for (const f of [0.38, 0.78]) { c.moveTo(x + r * f, y); c.ellipse(x, y, r * f, r, 0, 0, TAU); }
  c.moveTo(x, y - r); c.lineTo(x, y + r);
  for (const f of [-0.6, 0, 0.6]) { const w = Math.sqrt(1 - f * f) * r; c.moveTo(x - w, y + f * r); c.lineTo(x + w, y + f * r); }
  c.stroke();
};
function planet(c: Ctx, x: number, y: number, r: number, line: string, fill: string, lw: number): void {
  c.lineWidth = lw; c.strokeStyle = line; c.fillStyle = fill;
  c.beginPath(); c.ellipse(x, y, r * 1.8, r * 0.5, -0.35, 0, TAU); c.stroke();
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke();
  c.beginPath(); c.ellipse(x, y, r * 1.8, r * 0.5, -0.35, 0.05, Math.PI - 0.05); c.stroke();
}
/** Flag on a pole, foot at (x, y). kind 0 = three bands, 1 = twelve stars, 2 = offset cross, 3 = level bands, 4 = disc. `cloth` sizes the fabric alone. */
function flag(k: Ink, p: Palette, x: number, y: number, h: number, kind: number, dir = 1, cloth = h, line = p.ink): void {
  const c = k.c, w = cloth * 0.62 * dir, t = y - h, b = cloth * 0.42, white = p.dark ? p.ink : p.room;
  k.path([x, y, x, t]).done(null, 1.1, line);
  const box = (a: number, z: number, color: string) => { c.fillStyle = color; c.fillRect(x + w * a, t, w * (z - a), b); };
  if (kind === 0) { box(0, 1 / 3, p.blue); box(1 / 3, 2 / 3, white); box(2 / 3, 1, p.red); }
  else box(0, 1, kind === 3 || kind === 4 ? white : p.blue);
  if (kind === 1) twelve(c, x + w / 2, t + b / 2, b * 0.32, Math.max(0.7, b * 0.075), p.dark ? p.paper : p.room);
  if (kind === 2) { c.fillStyle = white; c.fillRect(x + w * 0.28, t, w * 0.15, b); c.fillRect(x, t + b * 0.4, w, b * 0.2); }
  if (kind === 3) { c.fillStyle = p.red; c.fillRect(x, t, w, b / 3); c.fillStyle = p.blue; c.fillRect(x, t + (b * 2) / 3, w, b / 3); }
  if (kind === 4) { c.fillStyle = p.red; c.beginPath(); c.arc(x + w / 2, t + b / 2, b * 0.3, 0, TAU); c.fill(); }
  k.path([x, t, x + w, t, x + w, t + b, x, t + b]).done(null, 0.7, line);
}
const cloud = (k: Ink, p: Palette, x: number, y: number, w: number) => {
  const c = k.c, r = w * 0.22;
  c.beginPath(); c.moveTo(x - w / 2, y); c.arc(x - w * 0.28, y - r * 0.6, r * 0.8, Math.PI * 0.8, Math.PI * 1.75); c.arc(x, y - r * 1.15, r * 1.1, Math.PI * 1.1, Math.PI * 1.95); c.arc(x + w * 0.28, y - r * 0.6, r * 0.8, Math.PI * 1.25, Math.PI * 0.2); c.closePath();
  k.done(p.room, 0.9);
};

// ---------- outside ----------
/** Paper or sky, with what stands on both sides of the building when there is room for it. */
export function drawOutsideWorld(k: Ink, l: Layout, p: Palette, ch: number): void {
  const c = k.c, { w, h } = l, rnd = prng(5 + ch), sky = skyOf(ch, p), night = ch >= 5;
  c.fillStyle = sky; c.fillRect(0, 0, w, h);
  if (!night) {
    // Paper fibres
    c.lineWidth = 0.7; c.strokeStyle = p.faint; c.globalAlpha = 0.6; c.beginPath();
    for (let i = 0, n = (w * h) / 1500; i < n; i++) { const x = rnd() * w, y = rnd() * h, a = rnd() * 6; c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 3.5, y + Math.sin(a) * 3.5); }
    c.stroke(); c.globalAlpha = 1;
  } else {
    c.fillStyle = p.dark ? p.ink : p.paper;
    for (let i = 0, n = (w * h) / (ch === 6 ? 620 : 900); i < n; i++) { const r = 0.45 + rnd() * rnd() * 1.5; c.globalAlpha = 0.35 + rnd() * 0.65; c.beginPath(); c.arc(rnd() * w, rnd() * h, r, 0, 7); c.fill(); }
    c.globalAlpha = 0.95;
    for (let i = 0; i < 16; i++) sparkle(c, rnd() * w, rnd() * h, 2.5 + rnd() * 4.5);
    c.globalAlpha = 1;
  }
  // Sides: only what fits whole.
  const m = l.ox - l.wall - 5, foot = l.oy + l.H + l.wall;
  if (m < Math.min(l.P * 0.42, 40)) return;
  const s = Math.min(m * 0.86, l.P * 1.05, 150), lx = Math.max((m + 2) / 2, m - s * 0.72), rx = w - lx;
  for (const [x, d] of [[lx, 1], [rx, -1]] as const) SIDE[ch](k, p, x, foot, s, d, l);
}
type Side = (k: Ink, p: Palette, x: number, y: number, s: number, dir: number, l: Layout) => void;
const tree = (k: Ink, p: Palette, x: number, y: number, s: number, round: boolean) => {
  k.path([x, y, x, y - s * 0.5]).done(null, 1.8);
  if (round) { k.oval(x, y - s * 0.85, s * 0.4, s * 0.45, p.room, 1.1); k.hatch(x, y - s * 1.12, s * 0.3, s * 0.6, 4, 0.5); }
  else { k.poly([x - s * 0.24, y - s * 0.3, x, y - s * 1.9, x + s * 0.24, y - s * 0.3], p.room, 1.1); k.hatch(x, y - s * 1.1, s * 0.13, s * 0.75, 4, 0.5); }
};
const SIDE: Side[] = [
  (k, p, x, y, s, d) => {
    tree(k, p, x, y, s, true);
    if (d < 0) { for (const q of [-0.28, 0.28]) k.oval(x + q * s, y - s * 0.14, s * 0.14, s * 0.14, null, 0.9); k.path([x - 0.28 * s, y - 0.14 * s, x - 0.08 * s, y - 0.38 * s, x + 0.2 * s, y - 0.36 * s, x + 0.28 * s, y - 0.14 * s]).done(null, 0.9); }
    else k.path([x - s * 0.4, y, x + s * 0.4, y]).done(null, 0.8);
  },
  (k, p, x, y, s) => {
    k.path([x, y, x, y - s * 1.5]).done(null, 1.9).poly([x - s * 0.15, y - s * 1.5, x + s * 0.15, y - s * 1.5, x + s * 0.2, y - s * 1.85, x - s * 0.2, y - s * 1.85], p.room, 1.1).poly([x - s * 0.24, y - s * 1.85, x, y - s * 2.05, x + s * 0.24, y - s * 1.85], p.ink, 0.8);
    k.poly([x - s * 0.18, y, x - s * 0.1, y - s * 0.16, x + s * 0.1, y - s * 0.16, x + s * 0.18, y], p.ink, 0.8);
  },
  (k, p, x, y, s, d) => { tree(k, p, x - d * s * 0.18, y, s * 0.9, false); flag(k, p, x + d * s * 0.34, y, s * 2.1, 0, -d, s * 0.95); },
  (k, p, x, y, s, d) => { for (let i = 0; i < 3; i++) flag(k, p, x + (i - 1) * s * 0.2 - d * s * 0.27, y - i * 2, s * (1.35 + i * 0.5), 1, d, s * 0.95); },
  (k, p, x, y, s, d, l) => { for (let i = 0, n = Math.max(3, Math.floor(l.H / (s * 0.95))); i < n; i++) flag(k, p, x - d * s * 0.3, y - i * s * 0.95, s * 0.85, [3, 0, 2, 4][(i + (d > 0 ? 0 : 2)) % 4], d); },
  (k, p, x, y, s, d, l) => {
    // Solar wings, half-way up the station.
    const c = k.c, line = p.dark ? p.ink : p.paper, cy = l.oy + l.H * 0.42, a = x - s * 0.5, n = 4, hh = Math.min(l.H * 0.5, s * 2);
    c.fillStyle = p.blue; c.fillRect(a, cy - hh / 2, s, hh); k.rect(a, cy - hh / 2, s, hh, null, 1.1, line);
    for (let i = 1; i < n; i++) k.path([a, cy - hh / 2 + (hh * i) / n, a + s, cy - hh / 2 + (hh * i) / n]).done(null, 0.6, line);
    k.path([x, cy - hh / 2, x, cy + hh / 2]).done(null, 0.6, line).path([x + d * s * 0.5, cy, x + d * (s * 0.5 + 12), cy]).done(null, 2, line);
    planet(c, x, y - s * 0.1, s * 0.22, line, p.red, l.lw);
  },
  (k, p, x, y, s, d, l) => {
    // Spiral nebula above, unfinished planet below.
    const c = k.c, cy = l.oy + l.H * 0.3;
    c.strokeStyle = p.blueSoft; c.lineWidth = l.lw * 1.2; c.beginPath();
    for (let a = 0; a < 15; a += 0.25) { const r = a * s * 0.032; c.lineTo(x + Math.cos(a * d) * r, cy + Math.sin(a * d) * r * 1.5); }
    c.stroke();
    c.setLineDash([3, 4]); c.strokeStyle = p.ink; c.lineWidth = l.lw; c.beginPath(); c.arc(x, y - s * 0.8, s * 0.34, 0, TAU); c.stroke(); c.setLineDash([]);
    c.beginPath(); c.arc(x, y - s * 0.8, s * 0.34, 2.4 * (d > 0 ? 0 : 1), 2 + 2.4 * (d > 0 ? 0 : 1)); c.stroke();
  },
];

/** Landing stage: in space the queue and the till need something to stand on. */
export function drawQuay(k: Ink, l: Layout, p: Palette, ch: number, queueH: number): void {
  if (ch !== 5) return;
  const c = k.c, X0 = l.ox - l.wall, by = l.oy + l.H + l.wall;
  c.fillStyle = p.floor; c.fillRect(X0, l.oy - l.wall - queueH, l.w - X0, queueH);
  const a = l.exitX - l.P * 1.65, b = Math.min(l.w, l.outX + 6), e = Math.min(l.E * 0.98, l.h - by - 1);
  c.fillRect(a, by, b - a, e);
  k.path([X0, l.oy - l.wall - queueH, l.w, l.oy - l.wall - queueH]).done(null, 1);
  k.hatch(a, by + e - 4, b - a, 4, 5, 0.8);
}

// ---------- building ----------
export function drawWalls(k: Ink, l: Layout, p: Palette, ch: number, open: boolean): void {
  const c = k.c, { ox, oy, W, H, wall, P, C } = l, X0 = ox - wall, Y0 = oy - wall, X1 = ox + W + wall, Y1 = oy + H + wall, w = X1 - X0, h = Y1 - Y0;
  const ring = (step: number, f: (x: number, y: number, side: number) => void) => {
    const nx = Math.max(2, Math.round(w / step)), ny = Math.max(2, Math.round(h / step));
    for (let i = 0; i <= nx; i++) { f(X0 + (w * i) / nx, Y0 + wall / 2, 0); f(X0 + (w * i) / nx, Y1 - wall / 2, 1); }
    for (let i = 1; i < ny; i++) { f(X0 + wall / 2, Y0 + (h * i) / ny, 2); f(X1 - wall / 2, Y0 + (h * i) / ny, 3); }
  };
  if (ch < 5) k.hatch(X1, Y0 + 8, 4, h - 4, 5, 0.6).hatch(X0 + 8, Y1, w - 4, 4, 5, 0.6);
  c.fillStyle = ch === 3 ? p.blueSoft : ch === 4 ? p.blue : p.room; c.fillRect(X0, Y0, w, h);
  if (ch === 0) k.hatch(X0, Y0, w, h, Math.max(3.4, wall * 0.62), 0.62);
  // Bricks
  if (ch === 1) ring(P * 0.17, (x, y, s) => { k.path(s < 2 ? [x, y - wall / 2, x, y + wall / 2] : [x - wall / 2, y, x + wall / 2, y]).done(null, 0.75); });
  if (ch === 2) k.hatch(X0, Y0, w, h, 2.6, 0.8);
  if (ch === 5) { c.fillStyle = p.dark ? p.room : p.faint; c.fillRect(X0, Y0, w, h); }
  c.fillStyle = p.floor; c.fillRect(ox, oy, W, H);
  if (ch === 6) {
    // Nothing holds this place up but a few points of light.
    c.setLineDash([1, 7]); c.strokeStyle = p.ink; c.lineWidth = l.lw * 1.9; c.strokeRect(X0, Y0, w, h); c.setLineDash([]);
    c.strokeStyle = p.soft; c.lineWidth = l.lw * 0.6; c.strokeRect(ox, oy, W, H);
    return;
  }
  if (open) c.setLineDash([C, C * 0.8]);
  k.rect(X0, Y0, w, h, null, ch === 2 ? 2 : 1.45).rect(ox, oy, W, H, null, 1);
  c.setLineDash([]);
  if (ch === 1) for (const x of [X0, X1]) for (const y of [Y0, Y1]) { const s = wall * 1.05; k.rect(x === X0 ? x - 1 : x - s * 1.5 + 1, y === Y0 ? y - 1 : y - s * 1.5 + 1, s * 1.5, s * 1.5, p.room, 1.3); }
  // Pilasters
  if (ch === 2) ring(P / 2, (x, y, s) => { const t = wall * 0.78; k.rect(x - (s < 2 ? t * 0.45 : t * 0.5), y - (s < 2 ? t * 0.5 : t * 0.45), s < 2 ? t * 0.9 : t, s < 2 ? t : t * 0.9, p.paper, 1); });
  // Glass curtain
  if (ch === 3) ring(P / 3, (x, y, s) => { k.path(s < 2 ? [x, y - wall / 2, x, y + wall / 2] : [x - wall / 2, y, x + wall / 2, y]).done(null, 0.6); });
  if (ch === 4) ring(P / 4, (x, y) => { c.fillStyle = p.dark ? p.paper : p.room; c.beginPath(); c.arc(x, y, Math.max(0.9, wall * 0.16), 0, TAU); c.fill(); });
  if (ch === 5) ring(P / 2, (x, y) => { k.oval(x, y, wall * 0.32, wall * 0.32, p.blue, 0.8); });
}

export function drawFloor(k: Ink, l: Layout, p: Palette, ch: number): void {
  const c = k.c, { ox, oy, W, H, P, C, rows } = l, cx = ox + W / 2, cy = oy + H / 2, rnd = prng(31 + ch);
  c.save(); c.beginPath(); c.rect(ox, oy, W, H); c.clip();
  if (ch === 0) {
    // Floorboards
    const g = C * 0.62; c.strokeStyle = p.faint; c.lineWidth = l.lw * 0.7; c.beginPath();
    for (let y = oy + g, r = 0; y < oy + H; y += g, r++) { c.moveTo(ox, y); c.lineTo(ox + W, y); for (let x = ox + ((r * 37) % 100) * P * 0.012; x < ox + W; x += P * 1.2) { c.moveTo(x, y - g); c.lineTo(x, y); } }
    c.stroke();
  }
  if (ch === 1) {
    // Chequered tiles
    const g = P / 4; c.fillStyle = p.faint; c.globalAlpha = 0.5;
    for (let r = 0; r * g < H; r++) for (let i = r % 2; i * g < W; i += 2) c.fillRect(ox + i * g, oy + r * g, g, g);
  }
  if (ch === 2) {
    // Herringbone parquet, then the red carpet
    const g = P / 5; c.strokeStyle = p.faint; c.lineWidth = l.lw * 0.8; c.beginPath();
    for (let x = ox; x < ox + W; x += g * 2) for (let y = oy - g; y < oy + H; y += g * 0.62) { c.moveTo(x, y); c.lineTo(x + g, y + g); c.lineTo(x + g * 2, y); }
    c.stroke();
    const s = C * 0.6;
    for (const [x, y, w, h] of [[ox + C / 2 - s / 2 + Math.min(2, l.cols - 1) * P, oy, s, H], [ox + C / 2 - s / 2 + Math.min(3, l.cols) * P, oy, s, H], [ox, oy + H - C / 2 - s / 2, W, s]]) {
      c.fillStyle = p.redSoft; c.globalAlpha = 0.75; c.fillRect(x, y, w, h); c.globalAlpha = 1; c.strokeStyle = p.red; c.lineWidth = 0.8; c.strokeRect(x, y, w, h);
    }
  }
  if (ch === 3) {
    c.strokeStyle = p.blueSoft; c.lineWidth = l.lw * 0.5; c.globalAlpha = 0.6; c.beginPath();
    for (let x = ox + C / 2; x < ox + W; x += P / 2) { c.moveTo(x, oy); c.lineTo(x, oy + H); }
    for (let y = oy + C / 2; y < oy + H; y += P / 2) { c.moveTo(ox, y); c.lineTo(ox + W, y); }
    c.stroke(); c.globalAlpha = 0.85;
    twelve(c, cx, cy, Math.min(W, H) * 0.39, P * 0.19, p.blueSoft);
  }
  if (ch === 4) { c.strokeStyle = p.blueSoft; c.lineWidth = l.lw * 1.4; c.globalAlpha = 0.8; globe(c, cx, cy, Math.min(W, H) * 0.47); }
  if (ch === 5) {
    // Deck plates and rivets
    c.strokeStyle = p.faint; c.lineWidth = l.lw; c.beginPath();
    for (let i = 0; i <= l.cols; i++) { c.moveTo(ox + C / 2 + i * P, oy); c.lineTo(ox + C / 2 + i * P, oy + H); }
    for (let r = 0; r <= rows; r++) { c.moveTo(ox, oy + C / 2 + r * P); c.lineTo(ox + W, oy + C / 2 + r * P); }
    c.stroke(); c.fillStyle = p.soft; c.globalAlpha = 0.8;
    for (let i = 0; i <= l.cols; i++) for (let r = 0; r <= rows; r++) for (const a of [-1, 1]) for (const b of [-1, 1]) { c.beginPath(); c.arc(ox + C / 2 + i * P + a * C * 0.3, oy + C / 2 + r * P + b * C * 0.3, 1.1, 0, 7); c.fill(); }
  }
  if (ch === 6) {
    c.fillStyle = p.paper; c.fillRect(ox, oy, W, H); c.fillStyle = p.ink;
    for (let i = 0, n = (W * H) / 420; i < n; i++) { c.globalAlpha = 0.25 + rnd() * 0.6; c.beginPath(); c.arc(ox + rnd() * W, oy + rnd() * H, 0.4 + rnd() * rnd() * 1.5, 0, 7); c.fill(); }
    // Constellations being filed
    const pts = Array.from({ length: 11 }, () => [ox + W * (0.06 + rnd() * 0.88), oy + H * (0.05 + rnd() * 0.9)]).sort((a, b) => a[1] - b[1]);
    c.globalAlpha = 0.6; c.strokeStyle = p.blueSoft; c.lineWidth = l.lw * 0.9; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
    c.globalAlpha = 1; c.fillStyle = p.ink; for (const [x, y] of pts) sparkle(c, x, y, P * 0.1);
  }
  c.restore();
}

/** Small objects along the two outer corridors and at the foot of the building. */
export function drawFurniture(k: Ink, l: Layout, p: Palette, ch: number): void {
  const { ox, oy, W, P, C, R, rows } = l, s = C * 0.86;
  for (let r = 0; r < rows; r++) for (const side of [0, 1]) {
    if ((r + side) % 2 === (ch % 2)) continue;
    ITEM[ch](k, p, ox + (side ? W - C / 2 : C / 2), oy + C + r * P + R * 0.62, s, r + side);
  }
}
type Item = (k: Ink, p: Palette, x: number, y: number, s: number, n: number) => void;
const ITEM: Item[] = [
  // Pot plant, umbrella stand
  (k, p, x, y, s, n) => {
    if (n % 3 === 1) { k.rect(x - s * 0.25, y - s * 0.5, s * 0.5, s * 0.5, p.room, 0.9).path([x - s * 0.1, y - s * 0.5, x - s * 0.2, y - s * 1.1]).done(null, 1.1).path([x + s * 0.1, y - s * 0.5, x + s * 0.16, y - s * 1.2]).done(null, 1.1, p.red); return; }
    k.poly([x - s * 0.3, y - s * 0.4, x + s * 0.3, y - s * 0.4, x + s * 0.2, y, x - s * 0.2, y], p.ink, 0.8);
    for (const a of [-0.42, 0, 0.42]) k.path([x, y - s * 0.4, x + a * s * 0.6, y - s * 0.9, x + a * s, y - s * 1.15]).done(null, 1);
  },
  // Bench seen from above, wall clock
  (k, p, x, y, s, n) => {
    if (n % 3 === 1) { k.oval(x, y - s * 0.5, s * 0.42, s * 0.42, p.room, 1).path([x, y - s * 0.78, x, y - s * 0.5, x + s * 0.2, y - s * 0.42]).done(null, 0.9); return; }
    k.rect(x - s * 0.28, y - s * 1.6, s * 0.56, s * 1.7, p.room, 0.9).path([x, y - s * 1.5, x, y]).done(null, 0.6);
  },
  // Bust of a forgotten minister
  (k, p, x, y, s) => { k.rect(x - s * 0.24, y - s * 0.55, s * 0.48, s * 0.55, p.room, 0.9).path([x - s * 0.36, y - s * 0.55, x - s * 0.2, y - s * 0.86, x + s * 0.2, y - s * 0.86, x + s * 0.36, y - s * 0.55], true).done(p.ink, 0.7).oval(x, y - s * 1.12, s * 0.22, s * 0.27, p.paper, 0.9); },
  // Sorting bins
  (k, p, x, y, s) => { for (let i = 0; i < 3; i++) k.rect(x - s * 0.24, y - s * (1.7 - i * 0.6), s * 0.48, s * 0.48, [p.blue, p.room, p.ink][i], 0.8); },
  // Delegation flags
  (k, p, x, y, s, n) => flag(k, p, x - s * 0.24, y, s * 1.6, [3, 2, 0, 4][n % 4]),
  // Hatch wheel
  (k, p, x, y, s) => { k.oval(x, y - s * 0.5, s * 0.44, s * 0.44, p.room, 1.1).path([x - s * 0.44, y - s * 0.5, x + s * 0.44, y - s * 0.5]).done(null, 0.8).path([x, y - s * 0.94, x, y - s * 0.06]).done(null, 0.8); },
  // Planets still in their box
  (k, p, x, y, s, n) => { if (n % 2) planet(k.c, x, y - s * 0.4, s * 0.27, p.ink, n % 4 === 1 ? p.red : p.blue, k.lw * 0.8); else cloud(k, p, x, y, s * 1.05); },
];

/** What keeps the queue in line. */
export function drawBarrier(k: Ink, l: Layout, p: Palette, ch: number, a: number, b: number, y: number, gap: number): void {
  const c = k.c, n = Math.max(3, Math.round((b - a) / (l.P * (ch === 3 ? 1.1 : 0.75)))), at = (i: number) => a + ((b - a) * i) / n;
  if (ch === 6) { c.fillStyle = p.ink; for (let i = 0; i <= n * 3; i++) { const u = a + ((b - a) * i) / (n * 3); if (i % 3) { c.beginPath(); c.arc(u, y - gap * 0.2, 0.9, 0, 7); c.fill(); } else sparkle(c, u, y - gap * 0.2, 3.6); } return; }
  c.strokeStyle = ch === 3 ? p.blue : p.red; c.lineWidth = l.lw * (ch === 2 ? 1.6 : 0.9); c.beginPath();
  for (let i = 0; i < n; i++) {
    const u = at(i), v = at(i + 1), top = y - gap * 0.36;
    if (ch === 3) { c.moveTo(u, top); c.lineTo(v, top); c.moveTo(u, top + 3); c.lineTo(v, top + 3); }
    else if (ch === 5) { c.moveTo(u + 3, top); c.lineTo(v - 3, top); }
    else { c.moveTo(u, top); c.quadraticCurveTo((u + v) / 2, y - gap * (ch === 4 ? 0.26 : 0.18), v, top); }
  }
  if (ch === 5) c.setLineDash([2, 3]);
  c.stroke(); c.setLineDash([]);
  if (ch === 4) for (let i = 0; i < n * 3; i++) { const u = a + ((b - a) * (i + 0.5)) / (n * 3), t = y - gap * 0.3; c.fillStyle = i % 2 ? p.red : p.blue; c.beginPath(); c.moveTo(u - 2.6, t); c.lineTo(u + 2.6, t); c.lineTo(u, t + 5); c.closePath(); c.fill(); }
  for (let i = 0; i <= n; i++) {
    const u = at(i);
    k.path([u, y - gap * 0.42, u, y]).done(null, ch === 2 ? 1.5 : 1.1).path([u - 2.5, y, u + 2.5, y]).done(null, 1.1);
    if (ch === 2 || ch === 5) { c.fillStyle = ch === 2 ? p.ink : p.red; c.beginPath(); c.arc(u, y - gap * 0.46, 2, 0, 7); c.fill(); }
  }
}

// ---------- sign ----------
/** Name of the place over the queue: ornament, plate, ornament. (cx, y) is the middle of the ground line. */
export function drawSign(k: Ink, l: Layout, p: Palette, ch: number, name: string, a: number, b: number, y: number, h: number): void {
  const c = k.c, night = ch === 5 && !p.dark, line = night ? p.paper : p.ink, text = name.toUpperCase(), cx = (a + b) / 2;
  let f = Math.max(10.5, Math.min(25, h * 0.46));
  const o = Math.min(h * 0.95, (b - a) * 0.15), room = b - a - o * 2 - 8;
  const width = (s: number) => { c.font = `700 ${s}px ${ch === 5 ? MONO : SANS}`; return c.measureText(text).width; };
  f = Math.min(f, (f * (room - f * 1.4)) / width(f));
  const w = width(f) + f * 1.4, ph = f * 1.55, x = cx - w / 2, t = y - ph, up = h - ph;
  const fill = ch === 3 ? p.blue : ch === 5 ? p.ink : ch === 2 ? p.ink : p.room, on = ch === 3 || ch === 2 || ch === 5 ? p.paper : p.ink;
  // Roof over the plate when there is height for it
  if (up > 7) {
    if (ch < 3) { k.poly([x - 4, t, cx, t - up * 0.86, x + w + 4, t], p.room, 1.3); if (ch === 2) k.hatch(cx - w * 0.2, t - up * 0.4, w * 0.4, up * 0.36, 4, 0.5); else if (up > 13) k.oval(cx, t - up * 0.36, up * 0.2, up * 0.2, p.paper, 1).path([cx, t - up * 0.5, cx, t - up * 0.36, cx + up * 0.1, t - up * 0.3]).done(null, 0.8); }
    if (ch === 3) twelve(c, cx, t - up * 0.48, up * 0.36, Math.max(1.2, up * 0.085), p.blue);
    if (ch === 4) { c.strokeStyle = p.blue; c.lineWidth = l.lw; globe(c, cx, t - up * 0.5, up * 0.42); }
    if (ch === 5) { k.path([cx, t, cx, t - up * 0.45]).done(null, 1.2, line); c.strokeStyle = line; c.beginPath(); c.arc(cx, t - up * 0.62, up * 0.3, 0.2, Math.PI - 0.2); c.closePath(); c.stroke(); }
    if (ch === 6) { c.strokeStyle = p.ink; c.lineWidth = l.lw; c.beginPath(); for (let i = 1; i < 12; i++) { const g = -Math.PI + (i * Math.PI) / 12; c.moveTo(cx + Math.cos(g) * w * 0.3, t + Math.sin(g) * up * 0.45); c.lineTo(cx + Math.cos(g) * w * 0.44, t + Math.sin(g) * up * 0.88); } c.stroke(); }
  }
  if (ch === 6) { c.fillStyle = p.paper; c.fillRect(x, t, w, ph); } else k.rect(x, t, w, ph, fill, 1.4, night ? p.paper : undefined);
  if (ch === 1 || ch === 4) k.rect(x + 2.5, t + 2.5, w - 5, ph - 5, null, 0.6);
  k.text(text, cx, y - ph * 0.29, f, on, ch === 5 ? MONO : SANS, 700);
  for (const d of [-1, 1]) {
    const q = cx + d * (w / 2 + o * 0.62);
    if (ch === 0) flag(k, p, q - d * o * 0.3, y, h * 0.98, 0, d);
    if (ch === 1) k.path([q, y, q, y - h * 0.6]).done(null, 1.4).oval(q, y - h * 0.76, h * 0.15, h * 0.17, p.room, 1.1).path([q - h * 0.1, y, q + h * 0.1, y]).done(null, 1.6);
    if (ch === 2) for (const e of [-0.2, 0.2]) { const u = q + e * o; k.rect(u - o * 0.1, y - h * 0.8, o * 0.2, h * 0.8, p.room, 1).path([u - o * 0.17, y - h * 0.84, u + o * 0.17, y - h * 0.84]).done(null, 1.7).path([u - o * 0.17, y, u + o * 0.17, y]).done(null, 1.5); }
    if (ch === 3) flag(k, p, q - d * o * 0.3, y, h * 0.98, 1, d);
    if (ch === 4) { for (const e of [0, 1]) flag(k, p, q + d * (e * o * 0.42 - o * 0.4), y, h * (0.98 - e * 0.2), d > 0 ? 2 + e : 4 - e, d); }
    if (ch === 5) { if (d < 0) planet(c, q, y - h * 0.45, h * 0.24, line, p.red, l.lw); else { c.fillStyle = line; sparkle(c, q - 2, y - h * 0.65, h * 0.26); sparkle(c, q + h * 0.22, y - h * 0.22, h * 0.13); } }
    if (ch === 6) cloud(k, p, q, y - 2, o * 1.2);
  }
}
