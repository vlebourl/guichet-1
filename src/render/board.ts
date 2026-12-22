import type { Board, BoardHost } from '../contracts';
import { ROOM_IDS } from '../core/content';
import { ROUTE_SAFETY_LIMIT, simulateRoute, stampCount } from '../core/engine';
import type { Derived, GameState, RoomId, RouteResult, RuleId } from '../core/types';
import { drawBubble } from './bubble';
import { Crowd, MAX_AGENTS } from './crowd';
import { Effects } from './effects';
import { TYPES, buildAtlas, drawBiro, drawStamper, type Atlas } from './figures';
import { Gestures } from './gestures';
import { Inspector } from './inspector';
import { CONTENT } from '../i18n/content';
import { LIGHT, MONO, SANS, makeCanvas, type Ctx, type Palette } from './ink';
import { computeLayout, roomX, roomY, type Layout } from './layout';
import { buildQueue, drawBase, type Queue } from './plan';
import { RoomArt, PAD } from './rooms';
import { paletteOf } from './scenery';
import { buildGeo, crackPoint, drawBadge, drawBadges, drawCrack, drawPen, drawTrail, type Geo } from './route';

const WORDS = { fr: ['VU', 'REÇU', 'INCOMPLET', 'VU', 'REÇU', 'À REFAIRE'], en: ['SEEN', 'RECEIVED', 'INCOMPLETE', 'SEEN', 'RECEIVED', 'REDO'] };
const FRAME_BUDGET = 14;

/** Visitors entering per second on screen: real up to 2 per second, then compressed. */
export const visualRate = (flow: number) => (flow <= 2 ? Math.max(0, flow) : 2 + 6.5 * Math.log10(flow / 2) ** 1.15);

export interface BoardStats { frameMs: number; agents: number; cap: number }
export function createBoard(canvas: HTMLCanvasElement, host: BoardHost): Board & { stats(): BoardStats } {
  const c = canvas.getContext('2d', { alpha: false }) as Ctx;
  const st = canvas.style;
  st.touchAction = 'none'; st.userSelect = 'none'; st.setProperty('-webkit-user-select', 'none'); st.setProperty('-webkit-touch-callout', 'none');
  if (!st.display) st.display = 'block';
  if (!st.width) st.width = '100%';
  if (!st.height) st.height = '100%';

  let l: Layout = computeLayout(300, 300, 1, 4), p: Palette = LIGHT, q: Queue = buildQueue(l), atlas: Atlas, art: RoomArt;
  let base: HTMLCanvasElement | null = null, ink: HTMLCanvasElement, inkC: Ctx;
  let t = 0, dirty = true, dead = false;
  let gridSig = -1, routeSig = -1, lookSig = -1;
  // Camera: when the building grows, the view starts from where it was and steps back.
  let camT = 1, camZ = 1, camX = 0, camY = 0, size = 0, place = '';
  // Read once per image: the host may compute them on demand.
  let S: GameState = host.state(), D: Derived = host.derived();
  let grid: (RoomId | null)[] = [];
  const hit = new Float32Array(64), pop = new Float32Array(64), no = new Float32Array(64), onRoute = new Uint8Array(64);
  // Route on paper, and the one being drawn
  let geo: Geo | null = null, shown = 0, inkDone = false, draftGeo: Geo | null = null, draftRes: RouteResult | null = null, draftV = -1, draftShown = 0, geoId = 0;
  let atlasKey = '';
  /** What the clerk at the first counter is saying, and for how long still. */
  let speech = '', speaks = 0;
  const crack = { x: 0, y: 0 };
  let crackAt = -1;
  // Money and noise are grouped: one figure at a time leaves the till.
  let cash = 0, cashWait = 0, crackWait = 0, till = 0, word = 0;
  let cost = 4, gap = 16, tune = 0, fill = true, trip = 1;

  const fx = new Effects();
  fx.onHit = (tile) => { if (tile >= 0) hit[tile] = 1; };
  fx.onBig = () => host.sfx('stamp', 1);
  const insp = new Inspector();
  const crowd = new Crowd({
    stop(tile) { if (hit[tile] < 0.35) hit[tile] = 1; },
    paid(type) {
      const o = D.outcomes, id = TYPES[type];
      for (let i = 0; i < o.length; i++) if (o[i].id === id) { cash += o[i].value * Math.max(1, D.flow / Math.max(0.01, crowd.rate)); break; }
      till = 1;
    },
    served(x, y) { fx.papers(x, y - l.hf, 5, 0.7); till = 1; if (cashWait <= 0) { cashWait = 0.2; host.sfx('cash', 0.5); } },
    crack(x, y) {
      fx.spot(x, y - l.hf * 0.5); fx.papers(x, y - l.hf, crackWait > 0 ? 2 : 10);
      if (crackWait <= 0) { crackWait = 0.55; host.sfx('crack', 0.4); }
    },
  });
  const ges = new Gestures(canvas, host, {
    layout: () => l, geo: () => geo,
    inspector(x, y) {
      if (!insp.hit(x, y)) return false;
      insp.grab();
      const v = host.onInspector();
      host.sfx('inspector', 1); fx.papers(insp.x, insp.y - insp.h * 0.5, 26, 1.2);
      fx.mark(host.state().settings.lang === 'fr' ? 'MUTÉ' : 'REASSIGNED', insp.x, insp.y - insp.h * 0.4, l.P * 1.05);
      fx.fly(insp.x, insp.y - insp.h, '+' + host.money(v), true, Math.max(17, l.P * 0.27)); fx.shake = 0.18;
      return true;
    },
    stamp,
    refused(tile) { if (tile >= 0) no[tile] = 0.45; host.sfx('deny', 0.6); },
  });
  /** One stroke, one visitor: the stamp falls on the counter, the money flies, he runs through the whole building. */
  function stamp(): void {
    if (dead || !base) return;
    const v = host.onStamp(), r = S.run.route, tile = r.find((i) => grid[i] === 'guichet') ?? r[0];
    if (tile === undefined) return;
    const x = roomX(l, tile) + l.R / 2, y = roomY(l, tile) + l.R / 2, w = WORDS[S.settings.lang];
    word = (word + 1 + Math.floor(Math.random() * 2)) % w.length;
    fx.slam(x + (Math.random() - 0.5) * l.R * 0.16, y, Math.max(56, l.R * 0.8), w[word], tile);
    if (v > 0) fx.fly(x + (Math.random() - 0.5) * l.R * 0.4, y - l.R * 0.3, '+' + host.money(v), true, Math.max(22, Math.min(40, l.P * 0.21)));
    for (let i = 0, n = Math.min(5, stampCount(S)); i < n; i++) crowd.rush(l);
    host.sfx('stamp', 0.75);
  }

  function resize(): void {
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300, raw = globalThis.devicePixelRatio || 1;
    // Big windows on dense screens: three million pixels are enough for ink.
    const dpr = Math.max(1, Math.min(raw, 3, Math.sqrt(5.2e6 / (w * h))));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    if (w !== l.w || h !== l.h || dpr !== l.dpr) { l = { ...l, w, h, dpr }; dirty = true; }
  }

  /** Chapter rule or the foreign law of a later universe. The plan never looks at the chapter itself: the daily puzzle has its own. */
  const has = (id: RuleId) => D.ctx.rule === id || D.ctx.extraRule === id;

  function rebuild(): void {
    const s = S, fr = s.settings.lang === 'fr', { cols, rows, blocked } = D.ctx, was = l, here = `${s.chapter}|${s.universe}`, same = !!base && here === place, grown = same && cols * rows > size;
    ges.reset(); st.cursor = s.run.manual ? 'none' : 'pointer';
    p = paletteOf(s.chapter, s.settings.dark);
    l = computeLayout(l.w, l.h, l.dpr, rows, cols); q = buildQueue(l);
    if (same && !s.settings.reducedMotion && was.P > l.P * 1.02) { camT = 0; camZ = was.P / l.P; camX = was.ox; camY = was.oy; }
    size = cols * rows; place = here;
    const [cv, k] = makeCanvas(canvas.width, canvas.height);
    k.scale(l.dpr, l.dpr);
    drawBase(k, l, p, q, { blocked, loop: has('vide'), stairs: has('escaliers'), chapter: s.chapter, fr, name: CONTENT[s.settings.lang].chapters[s.chapter].name, lots: s.run.manual });
    base = cv;
    [ink, inkC] = makeCanvas(canvas.width, canvas.height);
    art = new RoomArt(p, l.R, l.dpr, l.lw, fr, !s.settings.reducedMotion);
    const seen = TYPES.map((id) => D.outcomes.some((o) => o.id === id));
    // The people are the slowest thing to draw: keep them when only the window moved.
    const key = `${l.hf}|${l.dpr}|${p.dark}|${s.chapter}|${seen}`;
    if (key !== atlasKey) { atlasKey = key; atlas = buildAtlas(l.hf, l.dpr, p, seen, s.chapter); }
    fx.setup(l, p); fx.calm = s.settings.reducedMotion;
    crowd.clear(); insp.stop(); geo = null; routeSig = -1; draftV = -1; fill = true;
    if (!grown) gridSig = -1;
    dirty = false;
  }

  function newRoute(): void {
    const d = D, r = S.run.route;
    let same = 0;
    if (geo) while (same < geo.n && same < r.length && geo.route[same] === r[same]) same++;
    const old = geo, moved = !old || old.n !== r.length || same < r.length;
    if (moved) {
      geo = r.length ? buildGeo(l, r, has('vide'), ++geoId) : null;
      crowd.setGeo(geo);
      onRoute.fill(0); for (const i of r) onRoute[i] = 1;
      shown = geo ? (old ? geo.pStart[Math.min(same, geo.n)] : t < 1.5 ? 0 : geo.px.length) : 0;
      trip = 0.01; if (geo) for (let i = 0; i <= geo.n; i++) trip += geo.dur[i] + 0.2;
    }
    inkDone = false; crackAt = d.main.crackAt;
    if (geo && crackAt >= 0) crackPoint(l, geo, crackAt, crack);
    crowd.setOutcomes(d);
    if (fill) {
      // Opening shot, new size: the building is already full.
      fill = false; crowd.shuffleQueue(); crowd.qn = queueLength();
      if (geo) { crowd.silent = true; const v = entries(); const n = Math.ceil(Math.min(40, trip * 1.1) * 14); for (let i = 0; i < n; i++) crowd.update(l, 1 / 14, 1, v, crowd.qn); crowd.silent = false; }
    }
  }
  /** Visitors entering per second on screen, within what the crowd limit can carry. */
  function entries(): number { return D.valid ? Math.min(visualRate(D.flow), Math.min(crowd.cap * 0.97, 14 + S.run.route.length * 3.2) / trip) : 0; }
  /** The queue has no end: it always runs off the sheet. */
  const queueLength = () => q.n - 1;

  function look(): void {
    S = host.state(); D = host.derived();
    const s = S, o = s.settings, x = D.ctx;
    let sig = s.chapter * 64 + x.rows * 8 + x.cols * 65536 + D.outcomes.length * 1048576 + (s.run.manual ? 16384 : 0) + (o.dark ? 1 : 0) + (o.lang === 'fr' ? 2 : 0) + (o.reducedMotion ? 4 : 0) + (has('vide') ? 4096 : 0) + (has('escaliers') ? 8192 : 0);
    for (let i = 0; i < x.blocked.length; i++) sig = (Math.imul(sig, 37) + x.blocked[i] + 1) | 0;
    if (sig !== lookSig) { lookSig = sig; dirty = true; }
    if (dirty) rebuild();
    // Rooms: whatever changed since the last image lands with a thump.
    let h = 17;
    const g = s.run.grid;
    for (let i = 0; i < g.length; i++) h = (Math.imul(h, 31) + (g[i] ? ROOM_IDS.indexOf(g[i]!.room) + 2 : 1)) | 0;
    if (h !== gridSig) {
      const quiet = gridSig === -1;
      for (let i = 0; i < g.length; i++) { const id = g[i]?.room ?? null; if (!quiet && id && grid[i] !== id) pop[i] = camT < 1 ? 2.6 : 1.01; grid[i] = id; }
      grid.length = g.length; gridSig = h;
    }
    if (ges.hand.draft) return;
    const r = s.run.route, m = D.main;
    h = r.length + 1;
    for (let i = 0; i < r.length; i++) { const e = m.steps[i]; h = (Math.imul(h, 33) + r[i] * 101 + (e ? Math.round((e.patience / m.patienceMax) * 40) + (e.note ? e.note.length * 53 : 0) : 7)) | 0; }
    h = (h * 5 + m.crackAt) | 0;
    if (h !== routeSig) { routeSig = h; newRoute(); }
  }

  function updateDraft(dt: number): void {
    const h = ges.hand;
    if (!h.draft) { draftGeo = null; draftV = -1; return; }
    if (draftV !== h.draftVersion) {
      const d = D, prev = draftGeo ?? geo;
      let same = 0;
      while (prev && same < prev.n && same < h.draft.length && prev.route[same] === h.draft[same]) same++;
      draftV = h.draftVersion;
      draftGeo = buildGeo(l, h.draft, has('vide'), -1);
      draftRes = simulateRoute(d.ctx, h.draft, d.patience);
      draftShown = Math.min(draftGeo.pStart[draftGeo.n], draftGeo.pStart[Math.min(same, draftGeo.n)]);
    }
    if (draftGeo) { const end = draftGeo.pStart[draftGeo.n]; draftShown = Math.min(end, draftShown + Math.max(120, (end - draftShown) * 9) * dt * 3); }
  }

  // ---------- drawing ----------
  function drawRooms(): void {
    const live = !S.settings.reducedMotion, pad = l.R * PAD, side = l.R * (1 + 2 * PAD), open = D.flow > 0;
    for (let i = 0; i < grid.length; i++) {
      const id = grid[i];
      // Still in its crate: the camera has not stepped back far enough.
      if (!id || pop[i] > 1.01) continue;
      const x = roomX(l, i), y = roomY(l, i), v = art.sprites(id), cv = v[(Math.floor(t * 2.6 + i * 0.37) % v.length)], at = live && open ? t + i * 1.7 : i * 1.7;
      const sq = live ? hit[i] * 0.045 : 0, z = live ? 1 + pop[i] * pop[i] * 0.42 : 1, off = no[i] > 0 && live ? Math.sin(t * 60) * 2.5 * no[i] : 0;
      if (sq || z !== 1 || off) {
        c.save(); c.translate(x + l.R / 2 + off, y + l.R); c.scale(z * (1 + sq * 0.6), z * (1 - sq)); c.translate(-x - l.R / 2, -y - l.R);
        c.drawImage(cv, x - pad, y - pad, side, side); art.live(c, id, x, y, at, hit[i]); c.restore();
      } else { c.drawImage(cv, x - pad, y - pad, side, side); art.live(c, id, x, y, at, hit[i]); }
    }
    for (let i = 0; i < grid.length; i++) if (no[i] > 0) {
      const x = roomX(l, i), y = roomY(l, i);
      c.globalAlpha = Math.min(1, no[i] * 4); c.strokeStyle = p.red; c.lineWidth = l.lw * 2; c.strokeRect(x, y, l.R, l.R);
      c.beginPath(); c.moveTo(x + 5, y + 5); c.lineTo(x + l.R - 5, y + l.R - 5); c.moveTo(x + l.R - 5, y + 5); c.lineTo(x + 5, y + l.R - 5); c.stroke(); c.globalAlpha = 1;
    }
  }
  /** Time passes for what has just been installed; it lands with a thump. */
  function land(dt: number): void {
    for (let i = 0; i < grid.length; i++) {
      hit[i] = Math.max(0, hit[i] - dt * 4.2); no[i] = Math.max(0, no[i] - dt);
      const was = pop[i];
      if (!was) continue;
      pop[i] = Math.max(0, was - dt * 5);
      if (was > 1 && pop[i] <= 1 && grid[i]) { host.sfx('place'); fx.papers(roomX(l, i) + l.R / 2, roomY(l, i) + l.R, 14); fx.shake = Math.max(fx.shake, 0.18); }
    }
  }

  function drawRouteLayer(dt: number): void {
    const h = ges.hand;
    if (h.draft && draftGeo) {
      drawPen(c, l, p, draftGeo, draftRes, draftShown, false);
      if (draftRes && draftRes.crackAt >= 0 && draftRes.crackAt < draftGeo.n) { crackPoint(l, draftGeo, draftRes.crackAt, tmp); drawCrack(c, l, p, tmp.x, tmp.y); }
      return;
    }
    if (!geo) return;
    const end = geo.px.length, m = D.main;
    if (!inkDone) {
      shown = Math.min(end, shown + Math.max(420, (end - shown) * 3.2) * dt);
      if (shown < end) { line(c, geo, m, shown); return; }
      inkC.setTransform(1, 0, 0, 1, 0, 0); inkC.clearRect(0, 0, ink.width, ink.height); inkC.setTransform(l.dpr, 0, 0, l.dpr, 0, 0);
      line(inkC, geo, m, end);
      if (crackAt >= 0) drawCrack(inkC, l, p, crack.x, crack.y);
      inkDone = true;
    }
    c.drawImage(ink, 0, 0, l.w, l.h);
  }
  /** His own pen when the player draws, a worn path on the floor otherwise. */
  const line = (k: Ctx, g: Geo, m: RouteResult, upto: number) => { if (S.run.manual) drawPen(k, l, p, g, m, upto, true); else drawTrail(k, l, p, g, upto); };
  const tmp = { x: 0, y: 0 };

  function drawNumbers(): void {
    if (!S.run.manual) return;
    const g = ges.hand.draft ? draftGeo : geo, res = ges.hand.draft ? draftRes : D.main;
    if (g) {
      let n = g.n;
      if (g === geo && !inkDone) { n = 0; while (n < g.n && g.pStart[n + 1] <= shown) n++; }
      drawBadges(c, p, g, res, n);
    }
    if (ges.hand.draft) return;
    // Where the pen can start: the entrance, or the last number.
    const u = (t * 0.9) % 1;
    c.strokeStyle = p.blue; c.lineWidth = l.lw * 1.5; c.globalAlpha = 1 - u; c.beginPath();
    if (g && g.n) c.arc(g.bx[g.n - 1], g.by[g.n - 1], g.br * (1.2 + u * 1.3), 0, 7); else c.arc(l.entX, l.oy - l.wall * 0.5, l.C * (0.7 + u), 0, 7);
    c.stroke(); c.globalAlpha = 1;
  }

  function drawHand(): void {
    const h = ges.hand;
    if (!S.run.manual) return;
    if (h.mode === 'trace' && draftGeo && h.draft) {
      const g = draftGeo, n = g.n, max = D.maxRoute, dry = h.dry > 0 || n >= max;
      const x0 = n ? g.bx[n - 1] : l.entX, y0 = n ? roomY(l, h.draft[n - 1]) + l.R + l.C * 0.4 : l.oy - l.wall, dx = h.x - (n ? g.stopX[n - 1] : x0), dy = h.y - y0;
      const sx = n ? g.stopX[n - 1] : x0, len = Math.hypot(dx, dy);
      // Loose line from the last stop to the tip of the pen
      c.strokeStyle = dry ? p.blueSoft : p.blue; c.lineWidth = Math.max(1.5, l.lw * 1.12) * (dry ? 0.7 : 1); c.lineCap = 'round'; if (dry) c.setLineDash([3, 7]);
      c.beginPath(); c.moveTo(sx, y0);
      const m = Math.max(3, Math.ceil(len / 7));
      for (let i = 1; i <= m; i++) { const f = i / m, w = Math.sin(f * Math.PI) * (Math.sin(f * 11 + 1) * 1.6 + len * 0.03); c.lineTo(sx + dx * f - (dy / (len || 1)) * w, y0 + dy * f + (dx / (len || 1)) * w); }
      c.stroke(); c.setLineDash([]);
      const shake = h.dry > 0 && !fx.calm ? Math.sin(t * 60) * 2.4 : 0;
      drawBiro(c, p, h.x + shake, h.y, Math.max(34, l.P * 0.42), dry, l.lw);
      if (n) drawBadge(c, p, g.bx[n - 1], g.by[n - 1], g.br * 1.25, String(n), 0);
      // Steps left, kept clear of the finger
      const f = Math.max(13, l.P * 0.17), tx = Math.max(f * 2.6, Math.min(l.w - f * 2.6, h.x - f * 2.8)), ty = Math.max(f * 2, h.y - l.P * 0.62 - (h.touch ? f : 0));
      const txt = h.dry > 0 ? (S.settings.lang === 'fr' ? "Plus d'encre" : 'Out of ink') : max < ROUTE_SAFETY_LIMIT ? `${n}/${max}` : String(n);
      c.font = `700 ${f}px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      const w = c.measureText(txt).width + f * 0.9, bx = Math.max(w / 2 + 3, tx);
      c.fillStyle = dry ? p.red : p.blue; c.fillRect(bx - w / 2, ty - f * 0.95, w, f * 1.4); c.fillStyle = p.paper; c.fillText(txt, bx, ty + f * 0.05);
      return;
    }
    if (h.over && !h.touch) drawBiro(c, p, h.x, h.y, Math.max(34, l.P * 0.42), false, l.lw);
  }

  /** Small stamp that strikes the counter each time a visitor is served. */
  function drawStrikes(): void {
    const s = l.R * 0.19;
    for (let i = 0; i < grid.length; i++) if (hit[i] > 0.02 && grid[i] && onRoute[i]) {
      const u = 1 - hit[i], x = roomX(l, i) + l.R * 0.93, y = roomY(l, i) + l.R * 1.03, up = u < 0.25 ? 0 : (u - 0.25) / 0.75;
      c.globalAlpha = Math.min(1, hit[i] * 2.5);
      c.fillStyle = p.red; c.fillRect(x - s * 0.55, y - 1, s * 1.1, 2.5);
      drawStamper(c, p, x, y - up * s * 1.6, s, u < 0.25 ? 1 - u * 4 : 0, l.lw * 0.8);
    }
    c.globalAlpha = 1;
  }
  /** The drawer of the till opens at each payment. */
  function drawTill(): void {
    if (till <= 0) return;
    const tw = l.P * 0.4, tx = l.exitX - l.P * 0.42 - tw, by = l.oy + l.H + l.wall + Math.min(l.E * 0.86, l.P * 0.48), th = Math.min(l.P * 0.3, l.E * 0.55), o = till * tw * 0.2;
    c.fillStyle = p.red; c.strokeStyle = p.ink; c.lineWidth = l.lw; c.fillRect(tx - o * 0.3, by - th * 0.42, tw + o * 0.6, th * 0.4 + o * 0.4); c.strokeRect(tx - o * 0.3, by - th * 0.42, tw + o * 0.6, th * 0.4 + o * 0.4);
  }

  function drawSpeech(dt: number): void {
    if (speaks <= 0 || camT < 1) return;
    speaks -= dt;
    const i = S.run.route.find((k) => grid[k] === 'guichet');
    if (i !== undefined) drawBubble(c, l, p, speech, roomX(l, i) + l.R * 0.37, roomY(l, i) + l.R * 0.12, l.R * 0.7, p.ink);
  }

  /** Where the view stands while the building grows: never a blank edge. */
  function camera(dt: number): void {
    camT = Math.min(1, camT + dt / 0.9);
    const e = 1 - (1 - camT) ** 3, z = camZ + (1 - camZ) * e;
    fx.z = z;
    fx.tx = Math.min(0, Math.max(l.w * (1 - z), camX + (l.ox - camX) * e - l.ox * z));
    fx.ty = Math.min(0, Math.max(l.h * (1 - z), camY + (l.oy - camY) * e - l.oy * z));
    if (camT >= 1) { fx.z = 1; fx.tx = fx.ty = 0; }
  }

  function frame(dtRaw: number, _now: number): void {
    if (dead) return;
    const a = performance.now(), dt = Math.min(0.1, Math.max(0, dtRaw));
    t += dt;
    look();
    const h = ges.hand;
    ges.tick(dt); updateDraft(dt);
    camera(dt); land(dt);
    till = Math.max(0, till - dt * 5); cashWait -= dt; crackWait -= dt;
    crowd.update(l, dt, 1, entries(), queueLength());
    if (cash > 0 && cashWait <= 0) {
      fx.fly(l.exitX - l.P * 0.62, l.oy + l.H + l.wall + l.E * 0.35, '+' + host.money(cash), false, Math.max(13, Math.min(24, l.P * 0.19)));
      host.sfx('cash', 0.35); cash = 0; cashWait = 0.9;
    }
    if (insp.update(dt)) host.onEscape?.();
    fx.update(dt);

    const shake = fx.calm ? 0 : Math.min(1, fx.shake * 7), dx = shake ? Math.sin(t * 95) * 1.8 * shake : 0, dy = shake ? Math.cos(t * 83) * 1.4 * shake : 0;
    const { z, tx, ty } = fx, d = l.dpr;
    c.setTransform(z, 0, 0, z, Math.round((tx + dx) * d), Math.round((ty + dy) * d));
    c.drawImage(base!, 0, 0);
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (shake) { c.fillStyle = p.paper; if (dx > 0) c.fillRect(0, 0, 4, canvas.height); else c.fillRect(canvas.width - 5, 0, 5, canvas.height); if (dy > 0) c.fillRect(0, 0, canvas.width, 4); else c.fillRect(0, canvas.height - 5, canvas.width, 5); }
    c.setTransform(d * z, 0, 0, d * z, (tx + dx) * d, (ty + dy) * d);
    drawRooms(); drawTill(); drawRouteLayer(dt); drawStrikes(); fx.drawUnder(c);
    crowd.drawQueue(c, l, atlas, q, t);
    if (!h.draft) {
      crowd.draw(c, l, atlas, p, t, fx.calm);
      // A dense crowd hides the pen line: let it show through.
      if (inkDone && geo && crowd.n > 110) { c.globalAlpha = Math.min(0.42, (crowd.n - 110) / 300); c.drawImage(ink, 0, 0, l.w, l.h); }
    }
    c.globalAlpha = 1;
    drawNumbers(); insp.draw(c, l, p, t, fx.calm); drawSpeech(dt); drawHand();
    c.setTransform(d * z, 0, 0, d * z, tx * d, ty * d); fx.draw(c);

    // Keep the image under budget: fewer visitors rather than a slower game.
    cost += (performance.now() - a - cost) * 0.06;
    if (dtRaw > 0 && dtRaw < 0.25) gap += (dtRaw * 1000 - gap) * 0.04;
    tune += dt;
    if (tune > 0.7) {
      tune = 0;
      if (cost > FRAME_BUDGET || (gap > 24 && crowd.n > 120)) crowd.cap = Math.max(90, Math.floor(Math.min(crowd.cap, crowd.n) * 0.85));
      else if (cost < FRAME_BUDGET * 0.6 && gap < 20) crowd.cap = Math.min(MAX_AGENTS, crowd.cap + 25);
    }
  }

  const refont = () => { dirty = true; };
  const fonts = document.fonts;
  fonts?.addEventListener?.('loadingdone', refont);
  // Canvas text does not always trigger the download by itself.
  void Promise.all([fonts?.load(`700 20px ${MONO}`), fonts?.load(`700 20px ${SANS}`), fonts?.load(`600 20px ${SANS}`)]).catch(() => {});
  resize();

  return {
    frame, resize, stamp,
    say(text) { speech = text; speaks = 7; },
    bump(room) { for (let i = 0; i < grid.length; i++) if (grid[i] === room) { pop[i] = 1; hit[i] = 1; } },
    activate: (tile) => ges.activate(tile),
    spawnInspector(say) { const came = !!base && insp.start(l, say); if (came) host.sfx('inspector', 0.5); return came; },
    celebrate(text) { if (!base) { look(); } cash = 0; fx.clear(); fx.celebrate(text); },
    destroy() { dead = true; ges.destroy(); fonts?.removeEventListener?.('loadingdone', refont); crowd.clear(); base = null; },
    stats: () => ({ frameMs: cost, agents: crowd.n, cap: crowd.cap }),
  };
}
