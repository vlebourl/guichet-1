import type { Board, BoardHost, Tool } from '../contracts';
import { ROOM_IDS } from '../core/content';
import { simulateRoute } from '../core/engine';
import type { Derived, GameState, RoomId, RouteResult, RuleId } from '../core/types';
import { Crowd, MAX_AGENTS } from './crowd';
import { Effects } from './effects';
import { TYPES, buildAtlas, drawBiro, drawStamper, type Atlas } from './figures';
import { Gestures } from './gestures';
import { Inspector } from './inspector';
import { DARK, LIGHT, MONO, SANS, makeCanvas, type Ctx, type Palette } from './ink';
import { computeLayout, roomX, roomY, type Layout } from './layout';
import { buildQueue, drawBase, type Queue } from './plan';
import { RoomArt, PAD } from './rooms';
import { badgeRadius, buildGeo, crackPoint, drawBadge, drawBadges, drawCrack, drawPen, type Geo } from './route';

const WORDS = { fr: ['VU', 'REÇU', 'INCOMPLET', 'VU', 'REÇU', 'À REFAIRE'], en: ['SEEN', 'RECEIVED', 'INCOMPLETE', 'SEEN', 'RECEIVED', 'REDO'] };
const FRAME_BUDGET = 14;

/** Visitors entering per second on screen: real up to 2 per second, then compressed. */
export const visualRate = (flow: number) => (flow <= 2 ? Math.max(0, flow) : 2 + 6.5 * Math.log10(flow / 2) ** 1.15);

export interface BoardStats { frameMs: number; agents: number; cap: number }
/** The contract, plus the keyboard entry and numbers for the demo page and the tests. */
export function createBoard(canvas: HTMLCanvasElement, host: BoardHost): Board & { activate(tile: number): boolean; stats(): BoardStats } {
  const c = canvas.getContext('2d', { alpha: false }) as Ctx;
  const st = canvas.style;
  st.touchAction = 'none'; st.userSelect = 'none'; st.setProperty('-webkit-user-select', 'none'); st.setProperty('-webkit-touch-callout', 'none');
  if (!st.display) st.display = 'block';
  if (!st.width) st.width = '100%';
  if (!st.height) st.height = '100%';

  let l: Layout = computeLayout(300, 300, 1, 4), p: Palette = LIGHT, q: Queue = buildQueue(l), atlas: Atlas, art: RoomArt;
  let base: HTMLCanvasElement | null = null, ink: HTMLCanvasElement, inkC: Ctx;
  let tool: Tool = { kind: 'stamp' }, t = 0, dirty = true, dead = false;
  let gridSig = -1, routeSig = -1, lookSig = -1;
  // Read once per image: the host may compute them on demand.
  let S: GameState = host.state(), D: Derived = host.derived();
  let grid: (RoomId | null)[] = [];
  const hit = new Float32Array(64), pop = new Float32Array(64), no = new Float32Array(64), onRoute = new Uint8Array(64);
  // Route on paper, and the one being drawn
  let geo: Geo | null = null, shown = 0, inkDone = false, draftGeo: Geo | null = null, draftRes: RouteResult | null = null, draftV = -1, draftShown = 0, geoId = 0;
  let atlasKey = '';
  const crack = { x: 0, y: 0 };
  let crackAt = -1;
  // Money and noise are grouped: one figure at a time leaves the till.
  let cash = 0, cashWait = 0, crackWait = 0, till = 0, word = 0, tickets = 0;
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
    crack(x, y) {
      fx.spot(x, y - l.hf * 0.5); fx.papers(x, y - l.hf, crackWait > 0 ? 2 : 10);
      if (crackWait <= 0) { crackWait = 0.55; host.sfx('crack', 0.4); }
    },
  });
  const ges = new Gestures(canvas, host, {
    layout: () => l, tool: () => tool, geo: () => geo,
    inspector(x, y) {
      if (!insp.hit(x, y)) return false;
      insp.grab();
      const v = host.onInspector();
      host.sfx('inspector', 1); fx.papers(insp.x, insp.y - insp.h * 0.5, 26, 1.2);
      fx.mark(host.state().settings.lang === 'fr' ? 'MUTÉ' : 'REASSIGNED', insp.x, insp.y - insp.h * 0.4, l.P * 1.05);
      fx.fly(insp.x, insp.y - insp.h, '+' + host.money(v), true, Math.max(17, l.P * 0.27)); fx.shake = 0.18;
      return true;
    },
    stamped(tile) {
      const v = host.onStamp(tile), x = roomX(l, tile) + l.R / 2, y = roomY(l, tile) + l.R / 2, w = WORDS[host.state().settings.lang];
      word = (word + 1 + Math.floor(Math.random() * 2)) % w.length;
      fx.slam(x + (Math.random() - 0.5) * l.R * 0.16, y, l.R * 0.86, w[word], tile);
      if (v > 0) fx.fly(x + (Math.random() - 0.5) * l.R * 0.4, y - l.R * 0.28, '+' + host.money(v), true, Math.max(14, l.P * 0.2));
      host.sfx('stamp', host.state().run.zealLeft > 0 ? 1 : 0.7);
    },
    placed(tile) { pop[tile] = 1; },
    sold(tile, done) { if (!done()) return false; fx.papers(roomX(l, tile) + l.R / 2, roomY(l, tile) + l.R / 2, 14, 0.9); return true; },
    refused(tile) { if (tile >= 0) no[tile] = 0.45; host.sfx('deny', 0.6); },
  });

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
    const s = S, fr = s.settings.lang === 'fr';
    ges.reset();
    p = s.settings.dark ? DARK : LIGHT;
    l = computeLayout(l.w, l.h, l.dpr, D.ctx.rows); q = buildQueue(l);
    const [cv, k] = makeCanvas(canvas.width, canvas.height);
    k.scale(l.dpr, l.dpr); drawBase(k, l, p, q, D.ctx.blocked, has('vide'), has('escaliers'), s.chapter, fr); base = cv;
    [ink, inkC] = makeCanvas(canvas.width, canvas.height);
    art = new RoomArt(p, l.R, l.dpr, l.lw, fr, !s.settings.reducedMotion);
    const seen = TYPES.map((id) => D.outcomes.some((o) => o.id === id));
    // The people are the slowest thing to draw: keep them when only the window moved.
    const key = `${l.hf}|${l.dpr}|${p.dark}|${seen}`;
    if (key !== atlasKey) { atlasKey = key; atlas = buildAtlas(l.hf, l.dpr, p, seen); }
    fx.setup(l, p); fx.calm = s.settings.reducedMotion;
    crowd.clear(); insp.stop(); geo = null; gridSig = routeSig = -1; draftV = -1; fill = true;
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
  function entries(): number { return D.valid ? Math.min(visualRate(D.flow), (crowd.cap * 0.97) / trip) : 0; }
  function queueLength(): number {
    const d = D;
    return Math.min(q.n - 2, Math.round(q.n * Math.min(1, 0.42 + 0.08 * Math.log2(1 + d.arrivals) + (d.bottleneck >= 0 ? 0.35 : 0))));
  }

  function look(): void {
    S = host.state(); D = host.derived();
    const s = S, o = s.settings, x = D.ctx;
    let sig = s.chapter * 64 + x.rows * 8 + (o.dark ? 1 : 0) + (o.lang === 'fr' ? 2 : 0) + (o.reducedMotion ? 4 : 0) + (has('vide') ? 4096 : 0) + (has('escaliers') ? 8192 : 0);
    for (let i = 0; i < x.blocked.length; i++) sig = (Math.imul(sig, 37) + x.blocked[i] + 1) | 0;
    if (sig !== lookSig) { lookSig = sig; dirty = true; }
    if (dirty) rebuild();
    // Rooms: whatever changed since the last image lands with a thump.
    let h = 17;
    const g = s.run.grid;
    for (let i = 0; i < g.length; i++) h = (Math.imul(h, 31) + (g[i] ? ROOM_IDS.indexOf(g[i]!.room) + 2 : 1)) | 0;
    if (h !== gridSig) {
      const quiet = gridSig === -1;
      for (let i = 0; i < g.length; i++) { const id = g[i]?.room ?? null; if (!quiet && id && grid[i] !== id) pop[i] = 1; grid[i] = id; }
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
    const s = S, h = ges.hand, live = !s.settings.reducedMotion, pad = l.R * PAD, size = l.R * (1 + 2 * PAD);
    for (let i = 0; i < grid.length; i++) {
      const id = grid[i];
      if (!id) continue;
      const x = roomX(l, i), y = roomY(l, i), v = art.sprites(id), cv = v[(Math.floor(t * 2.6 + i * 0.37) % v.length)];
      const pressed = h.mode === 'press' && h.tile === i ? 0.035 : 0, sq = live ? hit[i] * 0.045 + pressed : pressed, z = live ? 1 + pop[i] * pop[i] * 0.42 : 1, off = no[i] > 0 && live ? Math.sin(t * 60) * 2.5 * no[i] : 0;
      const ghosted = h.mode === 'drag' && h.from === i;
      if (ghosted) c.globalAlpha = 0.25;
      if (sq || z !== 1 || off) {
        c.save(); c.translate(x + l.R / 2 + off, y + l.R); c.scale(z * (1 + sq * 0.6), z * (1 - sq)); c.translate(-x - l.R / 2, -y - l.R);
        c.drawImage(cv, x - pad, y - pad, size, size); art.live(c, id, x, y, live ? t + i * 1.7 : i * 1.7, hit[i]); c.restore();
      } else { c.drawImage(cv, x - pad, y - pad, size, size); art.live(c, id, x, y, live ? t + i * 1.7 : i * 1.7, hit[i]); }
      c.globalAlpha = 1;
      if (tool.kind === 'sell') cross(x + l.R - badgeRadius(l) * 0.5, y + badgeRadius(l) * 0.4, badgeRadius(l) * 1.1);
    }
  }
  function cross(x: number, y: number, r: number): void {
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = p.paper; c.fill(); c.strokeStyle = p.red; c.lineWidth = l.lw * 1.2; c.stroke();
    c.beginPath(); c.moveTo(x - r * 0.45, y - r * 0.45); c.lineTo(x + r * 0.45, y + r * 0.45); c.moveTo(x + r * 0.45, y - r * 0.45); c.lineTo(x - r * 0.45, y + r * 0.45); c.stroke();
  }
  function lot(i: number, on: boolean): void {
    const x = roomX(l, i), y = roomY(l, i);
    c.strokeStyle = p.blue; c.lineWidth = l.lw * (on ? 2 : 1.2); c.setLineDash(on ? [] : [6, 5]); c.lineDashOffset = -t * 9;
    if (on) { c.globalAlpha = 0.14; c.fillStyle = p.blue; c.fillRect(x, y, l.R, l.R); c.globalAlpha = 1; }
    c.strokeRect(x + 1, y + 1, l.R - 2, l.R - 2); c.setLineDash([]);
  }
  function ghost(id: RoomId, x: number, y: number, a: number): void {
    const size = l.R * (1 + 2 * PAD), pad = l.R * PAD;
    c.globalAlpha = a; c.drawImage(art.sprites(id)[0], x - pad, y - pad, size, size); art.live(c, id, x, y, t, 0); c.globalAlpha = 1;
  }
  const isFree = (i: number) => i >= 0 && i < grid.length && !grid[i] && !D.ctx.blocked.includes(i);

  function drawAim(): void {
    const h = ges.hand;
    if (tool.kind === 'place') {
      for (let i = 0; i < grid.length; i++) if (isFree(i)) lot(i, false);
      if (h.over && isFree(h.tile)) { lot(h.tile, true); ghost(tool.room, roomX(l, h.tile), roomY(l, h.tile), 0.75); }
    } else if (h.mode === 'drag') {
      for (let i = 0; i < grid.length; i++) if (isFree(i)) lot(i, i === h.tile);
      if (h.tile >= 0 && h.tile !== h.from && grid[h.tile]) lot(h.tile, true);
    }
    for (let i = 0; i < grid.length; i++) if (no[i] > 0) {
      const x = roomX(l, i), y = roomY(l, i);
      c.globalAlpha = Math.min(1, no[i] * 4); c.strokeStyle = p.red; c.lineWidth = l.lw * 2; c.strokeRect(x, y, l.R, l.R);
      c.beginPath(); c.moveTo(x + 5, y + 5); c.lineTo(x + l.R - 5, y + l.R - 5); c.moveTo(x + l.R - 5, y + 5); c.lineTo(x + 5, y + l.R - 5); c.stroke(); c.globalAlpha = 1;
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
      if (shown < end) { drawPen(c, l, p, geo, m, shown, true); return; }
      inkC.setTransform(1, 0, 0, 1, 0, 0); inkC.clearRect(0, 0, ink.width, ink.height); inkC.setTransform(l.dpr, 0, 0, l.dpr, 0, 0);
      drawPen(inkC, l, p, geo, m, end, true);
      if (crackAt >= 0) drawCrack(inkC, l, p, crack.x, crack.y);
      inkDone = true;
    }
    c.drawImage(ink, 0, 0, l.w, l.h);
  }
  const tmp = { x: 0, y: 0 };

  function drawNumbers(): void {
    const g = ges.hand.draft ? draftGeo : geo, res = ges.hand.draft ? draftRes : D.main;
    if (g) {
      let n = g.n;
      if (g === geo && !inkDone) { n = 0; while (n < g.n && g.pStart[n + 1] <= shown) n++; }
      drawBadges(c, p, g, res, n);
    }
    if (tool.kind !== 'route' || ges.hand.draft) return;
    // Where the pen can start: the entrance, or the last number.
    const u = (t * 0.9) % 1;
    c.strokeStyle = p.blue; c.lineWidth = l.lw * 1.5; c.globalAlpha = 1 - u; c.beginPath();
    if (g && g.n) c.arc(g.bx[g.n - 1], g.by[g.n - 1], g.br * (1.2 + u * 1.3), 0, 7); else c.arc(l.entX, l.oy - l.wall * 0.5, l.C * (0.7 + u), 0, 7);
    c.stroke(); c.globalAlpha = 1;
  }

  function drawHand(): void {
    const h = ges.hand;
    if (h.mode === 'drag' && grid[h.from]) {
      const lift = h.touch ? l.R * 0.35 : 0;
      c.save(); c.translate(h.x, h.y - lift); c.rotate(-0.05); c.scale(1.06, 1.06); ghost(grid[h.from]!, -l.R / 2, -l.R / 2, 0.92); c.restore();
      return;
    }
    if (tool.kind !== 'route' && h.mode !== 'trace') return;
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
      const txt = h.dry > 0 ? (S.settings.lang === 'fr' ? "Plus d'encre" : 'Out of ink') : `${n}/${max}`;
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
  function drawOutside(): void {
    const d = D, f = Math.max(9.5, Math.min(16, l.P * 0.15));
    // Ticket display by the entrance
    const n = 100 + (tickets % 900), x = l.ox, y = l.oy - l.wall - q.gap * 0.96, w = l.P * 0.6;
    if (l.R > 34 && q.rows > 1) {
      c.fillStyle = p.ink; c.fillRect(x, y, w, f * 1.35); c.fillStyle = p.paper; c.font = `700 ${f}px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(ticketText(n), x + w / 2, y + f * 1.02);
    }
    if (till > 0) {
      const tw = l.P * 0.4, tx = l.exitX - l.P * 0.42 - tw, by = l.oy + l.H + l.wall + Math.min(l.E * 0.86, l.P * 0.48), th = Math.min(l.P * 0.3, l.E * 0.55), o = till * tw * 0.2;
      c.fillStyle = p.red; c.strokeStyle = p.ink; c.lineWidth = l.lw; c.fillRect(tx - o * 0.3, by - th * 0.42, tw + o * 0.6, th * 0.4 + o * 0.4); c.strokeRect(tx - o * 0.3, by - th * 0.42, tw + o * 0.6, th * 0.4 + o * 0.4);
    }
    if (d.bottleneck >= 0 && d.valid && !ges.hand.draft && tool.kind !== 'sell') {
      // The slowest room carries a clock.
      const r = badgeRadius(l), bx = roomX(l, d.bottleneck) + l.R - r * 0.4, by = roomY(l, d.bottleneck) + r * 0.3, a = fx.calm ? 1 : t * 3;
      c.beginPath(); c.arc(bx, by, r, 0, 7); c.fillStyle = p.paper; c.fill(); c.strokeStyle = p.red; c.lineWidth = Math.max(1.2, r * 0.2); c.stroke();
      c.beginPath(); c.moveTo(bx + Math.cos(a) * r * 0.62, by + Math.sin(a) * r * 0.62); c.lineTo(bx, by); c.lineTo(bx + Math.cos(a / 12) * r * 0.42, by + Math.sin(a / 12) * r * 0.42); c.stroke();
    }
  }
  let ticketN = -1, ticketS = '';
  const ticketText = (n: number) => { if (n !== ticketN) { ticketN = n; ticketS = `N° ${n}`; } return ticketS; };

  function frame(dtRaw: number, _now: number): void {
    if (dead) return;
    const a = performance.now(), dt = Math.min(0.1, Math.max(0, dtRaw));
    t += dt;
    look();
    const s = S, zeal = s.run.zealLeft > 0, h = ges.hand;
    ges.tick(dt); updateDraft(dt);
    for (let i = 0; i < grid.length; i++) { hit[i] = Math.max(0, hit[i] - dt * 4.2); pop[i] = Math.max(0, pop[i] - dt * 5); no[i] = Math.max(0, no[i] - dt); }
    till = Math.max(0, till - dt * 5); cashWait -= dt; crackWait -= dt;
    crowd.update(l, dt, zeal ? 3 : 1, entries(), queueLength());
    tickets = Math.floor(s.stats.visitors);
    if (cash > 0 && cashWait <= 0) {
      fx.fly(l.exitX - l.P * 0.62, l.oy + l.H + l.wall + l.E * 0.35, '+' + host.money(cash), false, Math.max(13, Math.min(24, l.P * 0.19)));
      host.sfx('cash', 0.35); cash = 0; cashWait = 0.42;
    }
    insp.update(dt); fx.update(dt);

    const shake = fx.calm ? 0 : Math.min(1, fx.shake * 7), dx = shake ? Math.sin(t * 95) * 1.8 * shake : 0, dy = shake ? Math.cos(t * 83) * 1.4 * shake : 0;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(base!, Math.round(dx * l.dpr), Math.round(dy * l.dpr));
    if (shake) { c.fillStyle = p.paper; if (dx > 0) c.fillRect(0, 0, 4, canvas.height); else c.fillRect(canvas.width - 5, 0, 5, canvas.height); if (dy > 0) c.fillRect(0, 0, canvas.width, 4); else c.fillRect(0, canvas.height - 5, canvas.width, 5); }
    c.setTransform(l.dpr, 0, 0, l.dpr, dx * l.dpr, dy * l.dpr);
    if (zeal) { c.strokeStyle = p.red; c.lineWidth = l.wall * 0.7; c.setLineDash([l.P * 0.3, l.P * 0.18]); c.lineDashOffset = fx.calm ? 0 : -t * l.P * 2.2; c.strokeRect(l.ox - l.wall / 2, l.oy - l.wall / 2, l.W + l.wall, l.H + l.wall); c.setLineDash([]); }
    drawRooms(); drawAim();
    drawOutside(); drawRouteLayer(dt); drawStrikes(); fx.drawUnder(c);
    crowd.drawQueue(c, l, atlas, q, t);
    if (!h.draft) {
      crowd.draw(c, l, atlas, p, t, fx.calm);
      // A dense crowd hides the pen line: let it show through.
      if (inkDone && geo && crowd.n > 110) { c.globalAlpha = Math.min(0.42, (crowd.n - 110) / 300); c.drawImage(ink, 0, 0, l.w, l.h); }
    }
    c.globalAlpha = 1;
    drawNumbers(); insp.draw(c, l, p, t, fx.calm); drawHand();
    c.setTransform(l.dpr, 0, 0, l.dpr, 0, 0); fx.draw(c);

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
    setTool(n) { if (n.kind !== tool.kind) ges.reset(); tool = n; st.cursor = n.kind === 'route' ? 'none' : n.kind === 'stamp' ? 'pointer' : 'crosshair'; },
    frame, resize,
    activate: (tile) => ges.activate(tile),
    spawnInspector() { if (!base) return; if (insp.start(l)) host.sfx('inspector', 0.5); },
    celebrate(text) { if (!base) { look(); } fx.celebrate(text); },
    destroy() { dead = true; ges.destroy(); fonts?.removeEventListener?.('loadingdone', refont); crowd.clear(); base = null; },
    stats: () => ({ frameMs: cost, agents: crowd.n, cap: crowd.cap }),
  };
}
