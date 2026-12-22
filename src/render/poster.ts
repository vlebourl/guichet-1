/** The picture players pass around: a sheet of the game's own paper with the plan, a red stamp and one sentence. */
import { CONTENT } from '../i18n/content';
import type { Derived, GameState, RoomId } from '../core/types';
import { Crowd } from './crowd';
import { imprint } from './effects';
import { TYPES, buildAtlas } from './figures';
import { MONO, SANS, makeCanvas, prng, type Ctx, type Palette } from './ink';
import { computeLayout, roomX, roomY } from './layout';
import { buildQueue, drawBase } from './plan';
import { PAD, RoomArt } from './rooms';
import { buildGeo, crackPoint, drawBadges, drawCrack, drawPen } from './route';
import { paletteOf } from './scenery';

export const POSTER_W = 1080, POSTER_H = 1350;
export const SITE = 'vlebourl.github.io/guichet-1';

/** A plan at one moment, detached from the game that goes on. */
export interface Shot { chapter: number; grid: (RoomId | null)[]; route: number[]; derived: Derived }
export const shotOf = (s: GameState, d: Derived): Shot => ({ chapter: s.chapter, grid: s.run.grid.map((t) => t?.room ?? null), route: [...s.run.route], derived: d });

export interface Share {
  shot: Shot; lang: 'fr' | 'en';
  /** Daily memo: offices in silhouette and no route, so that nothing is given away. */
  secret?: boolean;
  /** Name on the building, that of the post by default. */
  sign?: string;
  head: string; phrase: string; stamp: string; dare: string;
  /** Message sent along with the picture. */
  text: string;
  file: string;
}

function wrap(c: Ctx, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const w of text.split(' ')) { const e = lines.length - 1; if (e >= 0 && c.measureText(`${lines[e]} ${w}`).width <= width) lines[e] += ` ${w}`; else lines.push(w); }
  return lines;
}

function drawPlan(c: Ctx, p: Palette, x: Share, w: number, h: number, scale: number): void {
  const { shot } = x, { ctx, main } = shot.derived, fr = x.lang === 'fr', l = computeLayout(w, h, scale, ctx.rows, ctx.cols), q = buildQueue(l);
  const has = (id: string) => ctx.rule === id || ctx.extraRule === id, still = has('vide');
  drawBase(c, l, p, q, { blocked: ctx.blocked, loop: still, stairs: has('escaliers'), chapter: shot.chapter, fr, name: x.sign ?? CONTENT[x.lang].chapters[shot.chapter].name, lots: false });
  const art = new RoomArt(p, l.R, scale, l.lw, fr, false), pad = l.R * PAD, size = l.R * (1 + 2 * PAD);
  shot.grid.forEach((id, i) => {
    if (!id) return;
    const X = roomX(l, i), Y = roomY(l, i);
    if (!x.secret) { c.drawImage(art.sprites(id)[0], X - pad, Y - pad, size, size); art.live(c, id, X, Y, i * 1.7, 0); return; }
    c.fillStyle = p.room; c.fillRect(X, Y, l.R, l.R); c.strokeStyle = p.ink; c.lineWidth = l.lw * 1.5; c.strokeRect(X, Y, l.R, l.R);
    c.drawImage(art.silhouette(id, p.ink), X - pad, Y - pad, size, size);
  });
  const crowd = new Crowd({ stop() {}, paid() {}, served() {}, crack() {} }), geo = !x.secret && shot.route.length ? buildGeo(l, shot.route, still, 1) : null;
  const atlas = buildAtlas(l.hf, scale, p, TYPES.map((id) => shot.derived.outcomes.some((o) => o.id === id)), shot.chapter);
  if (geo) crowd.setGeo(geo);
  crowd.setOutcomes(shot.derived); crowd.shuffleQueue(); crowd.qn = q.n - 1;
  if (geo) {
    drawPen(c, l, p, geo, main, geo.px.length, true);
    if (main.crackAt >= 0) { const at = { x: 0, y: 0 }; crackPoint(l, geo, main.crackAt, at); drawCrack(c, l, p, at.x, at.y); }
    crowd.silent = true;
    for (let i = 0; i < 220; i++) crowd.update(l, 1 / 14, 1, 1.5, crowd.qn);
  }
  crowd.drawQueue(c, l, atlas, q, 0);
  if (geo) { crowd.draw(c, l, atlas, p, 0, true); drawBadges(c, p, geo, main, geo.n); }
}

/** Draws the whole sheet. Always on cream paper, except for the office that has no light yet. */
export async function drawPoster(x: Share): Promise<HTMLCanvasElement> {
  const fonts = document.fonts;
  await Promise.all([fonts?.load(`700 40px ${MONO}`), fonts?.load(`400 40px ${MONO}`), fonts?.load(`700 40px ${SANS}`)]).catch(() => {});
  const p = paletteOf(x.shot.chapter, false), [cv, c] = makeCanvas(POSTER_W, POSTER_H), M = 54, W = POSTER_W - 2 * M, rnd = prng(12);
  c.fillStyle = p.paper; c.fillRect(0, 0, POSTER_W, POSTER_H);
  c.strokeStyle = p.faint; c.lineWidth = 1.4; c.globalAlpha = 0.7; c.beginPath();
  for (let i = 0; i < 500; i++) { const a = rnd() * 6, X = rnd() * POSTER_W, Y = rnd() * POSTER_H; c.moveTo(X, Y); c.lineTo(X + Math.cos(a) * 8, Y + Math.sin(a) * 8); }
  c.stroke(); c.globalAlpha = 1;
  c.textBaseline = 'alphabetic'; c.fillStyle = p.ink; c.strokeStyle = p.ink;
  // Letterhead
  c.font = `700 34px ${SANS}`; c.textAlign = 'left'; c.fillText(x.head, M, 76, W * 0.72);
  c.textAlign = 'right'; c.fillText('Guichet 1', M + W, 76);
  c.lineWidth = 4; c.beginPath(); c.moveTo(M, 96); c.lineTo(M + W, 96); c.stroke();
  // Sentence: as large as three lines allow
  let size = 92, lines: string[] = [];
  for (; size > 48; size -= 4) { c.font = `700 ${size}px ${SANS}`; lines = wrap(c, x.phrase, W); if (lines.length <= 3 && lines.every((s) => c.measureText(s).width <= W)) break; }
  c.textAlign = 'left';
  lines.forEach((s, i) => c.fillText(s, M, 110 + size * (0.95 + i * 1.06)));
  const top = 110 + size * (lines.length * 1.06 + 0.12), foot = POSTER_H - 122, scale = 1.85;
  c.save(); c.beginPath(); c.rect(M, top, W, foot - top); c.clip(); c.translate(M, top); c.scale(scale, scale);
  drawPlan(c, p, x, W / scale, (foot - top) / scale, scale);
  c.restore();
  // Stamp across the lower corner of the plan
  const words = wrap(Object.assign(c, { font: `700 60px ${SANS}` }), x.stamp.toUpperCase(), 640), st = imprint(words, 540, 60 + 62 * words.length, 1, p.red, p.paper, 0.86);
  c.save(); c.translate(M + W - st.width / 2 - 8, foot - st.height / 2 - 20); c.rotate(-0.07); c.drawImage(st, -st.width / 2, -st.height / 2); c.restore();
  // Address
  c.lineWidth = 4; c.strokeStyle = p.ink; c.fillStyle = p.ink; c.beginPath(); c.moveTo(M, foot + 14); c.lineTo(M + W, foot + 14); c.stroke();
  c.textAlign = 'left'; c.font = `700 42px ${SANS}`; c.fillText(x.dare, M, POSTER_H - 44);
  const used = c.measureText(x.dare).width + 20;
  c.fillStyle = p.red; c.font = `700 40px ${MONO}`; c.textAlign = 'right'; c.fillText(SITE, M + W, POSTER_H - 44, W - used);
  return cv;
}
