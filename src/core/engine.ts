import { CHAPTERS, COLS, DECREES, LAWS, LAW_IDS, ROOMS, ROOM_IDS, SAVE_VERSION, UPGRADES, UPGRADE_IDS, VISITORS } from './content';
import type {
  DecreeId, Derived, GameState, LawId, RoomId, RouteContext, RouteResult, RunState, StepResult, TypeOutcome, UpgradeId,
} from './types';

export const BASE_PATIENCE = 30;
export const BASE_ROUTE = 5;
export const ZEAL_SECONDS = 12;
export const ZEAL_BOOST = 3;

// ---------- helpers ----------
const rec = <K extends string, V>(keys: readonly K[], v: V) => Object.fromEntries(keys.map((k) => [k, v])) as Record<K, V>;
export const chapterOf = (s: GameState) => CHAPTERS[s.chapter];
const has = (s: GameState, d: DecreeId) => s.run.decrees.includes(d);

/** Mulberry32 step: returns a number in [0,1) and advances s.seed. */
export function rand(s: { seed: number }): number {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function newRun(chapter: number, laws: Record<LawId, number>, decrees: DecreeId[] = []): RunState {
  const ch = CHAPTERS[chapter];
  const grid: RunState['grid'] = Array(COLS * ch.rows).fill(null);
  return {
    money: 15 * (laws.budget ? 10 ** laws.budget : 1), earned: 0, seconds: 0, grid, route: [],
    levels: rec(ROOM_IDS, 1), upgrades: rec(UPGRADE_IDS, 0), decrees, zeal: 0, zealLeft: 0,
  };
}

export function newGame(now: number, lang: 'fr' | 'en' = 'fr'): GameState {
  const laws = rec(LAW_IDS, 0);
  return {
    version: SAVE_VERSION, run: newRun(0, laws), chapter: 0, chapterMinutes: 0, universe: 1, ended: false,
    cerfa: 0, cerfaTotal: 0, laws, offer: [], achievements: [], daily: [], seen: [],
    stats: { earned: 0, minutes: 0, visitors: 0, cracks: 0, taps: 0, inspectors: 0, reforms: 0, playSeconds: 0, longestRoute: 0 },
    settings: { lang, sound: 0.7, music: 0.35, haptics: true, reducedMotion: false, dark: false },
    lastSeen: now, seed: (now ^ 0x9e3779b9) | 0,
  };
}

// ---------- geometry ----------
export const rowOf = (i: number) => Math.floor(i / COLS);
export const colOf = (i: number) => i % COLS;
/** Tile index, or -1 for the entrance (above the top-left cell) and -2 for the exit (below the bottom-right cell). */
export function cell(i: number, rows: number): [col: number, row: number] {
  return i === -1 ? [0, -1] : i === -2 ? [COLS - 1, rows] : [colOf(i), rowOf(i)];
}
export function walk(a: number, b: number, ctx: Pick<RouteContext, 'rows' | 'rule'>): { h: number; v: number } {
  const [ax, ay] = cell(a, ctx.rows), [bx, by] = cell(b, ctx.rows);
  let h = Math.abs(ax - bx), v = Math.abs(ay - by);
  if (ctx.rule === 'vide' && a >= 0 && b >= 0) { h = Math.min(h, COLS - h); v = Math.min(v, ctx.rows - v); }
  return { h, v };
}
export function neighbours(i: number, rows: number): number[] {
  const c = colOf(i), r = rowOf(i), out: number[] = [];
  if (c > 0) out.push(i - 1);
  if (c < COLS - 1) out.push(i + 1);
  if (r > 0) out.push(i - COLS);
  if (r < rows - 1) out.push(i + COLS);
  return out;
}

// ---------- the heart of the game: one visitor walks the route ----------
export const levelMul = (lvl: number) => lvl * 2 ** Math.floor(lvl / 25);

export function simulateRoute(ctx: RouteContext, route: number[], patienceMax: number): RouteResult {
  const steps: StepResult[] = [];
  let p = patienceMax, m = 1, value = 0, minutes = 0, prev = -1, prevRoom: RoomId | null = null;
  let calm = false, twice = false, freeWalk = false, lastPay = 0;
  const seen = new Map<number, number>();
  const kinds = new Set<RoomId>();
  const done = (crackAt: number): RouteResult => ({
    steps, crackAt, value: crackAt >= 0 ? value * ctx.crackKeep : value, minutes, patienceLeft: Math.max(0, p), patienceMax,
  });
  const go = (to: number): { cost: number; dist: number; pay: number } => {
    const { h, v } = walk(prev, to, ctx);
    const stairs = ctx.rule === 'escaliers';
    const cost = freeWalk ? 0 : (h + v * (stairs ? 2 : 1)) * ctx.walkCost;
    if (stairs) m += v * 0.05;
    const dist = h + v;
    return { cost, dist, pay: dist * ctx.corridorFee * ctx.feeMul * m };
  };

  for (let i = 0; i < route.length; i++) {
    const tile = route[i], id = ctx.grid[tile]?.room;
    if (!id) continue;
    const def = ROOMS[id];
    const w = go(tile);
    freeWalk = false;
    p -= w.cost; value += w.pay; minutes += w.dist * 2 * ctx.timeMul;

    const before = seen.get(tile) ?? 0;
    const loop = ctx.rule === 'boucle';
    const dv = loop ? 1 + 0.25 * before : ctx.dejaVu ** before;
    const novel = !kinds.has(id);
    let note: StepResult['note'] = before && !loop ? 'dejavu' : undefined;

    // A38 wants four different services already stamped.
    const refused = id === 'a38' && kinds.size < 4;

    if (def.annoy < 0) p = Math.min(patienceMax, p - def.annoy * (id === 'cafe' ? ctx.cafeBoost : 1) * (loop ? 0.5 ** before : dv));
    else if (calm) calm = false;
    else {
      let plants = 0;
      for (const n of neighbours(tile, ctx.rows)) if (ctx.grid[n]?.room === 'plante') plants++;
      let a = def.annoy * ctx.annoyMul * (1 - ctx.plant) ** plants;
      if (!loop) a *= 1 + 0.5 * before;
      if (refused) a *= 2;
      if (ctx.rule === 'vide') a *= 1.5;
      p -= a;
    }

    let fee = def.fee * levelMul(ctx.levels[id]);
    if (id === 'identite') fee *= 1 + 0.2 * i;
    if (id === 'archives') fee *= Math.max(1, kinds.size);
    if (id === 'reclamations') fee *= 1 + 5 * (1 - Math.max(0, p) / patienceMax);
    if (refused) { fee = 0; note = 'refused'; }
    if (ctx.rule === 'norme') {
      if (id === prevRoom) { fee = 0; note = 'norme'; }
      else if (novel) { m *= 1.12; note ??= 'nouveau'; }
    }
    let pay = fee * ctx.feeMul * m * dv;
    if (id === 'temps') pay += lastPay;
    if (twice && id !== 'commission') { pay *= 2; twice = false; note ??= 'doubled'; }
    if (ctx.rule === 'veto') {
      if (i % 4 === 3) { pay = 0; note = 'veto'; }
      else if (i % 4 === 0 && i > 0) { pay *= 3; note = 'afterveto'; }
    }

    value += pay; lastPay = pay;
    minutes += def.minutes * m * ctx.timeMul;
    m = (m + def.thick * dv) * (1 + (def.thickMul - 1) * Math.min(1, dv) * (id === 'photocopieuse' ? ctx.photoMul : 1));
    if (id === 'cafe') calm = true;
    if (id === 'commission') twice = true;
    if (id === 'tube') freeWalk = true;
    seen.set(tile, before + 1);
    if (id === 'derogation') { seen.clear(); seen.set(tile, before + 1); }
    kinds.add(id);

    steps.push({ tile, room: id, patience: Math.max(0, p), pay, corridor: w.pay, thickness: m, minutes, dist: w.dist, seenBefore: before, note });
    prev = tile; prevRoom = id;
    if (p <= 0) return done(steps.length - 1);
  }
  if (!steps.length) return done(-1);
  const w = go(-2);
  p -= w.cost; value += w.pay; minutes += w.dist * 2 * ctx.timeMul;
  return done(p <= 0 ? steps.length : -1);
}

// ---------- derived numbers ----------
export const universeMul = (s: GameState) => 3 ** (s.universe - 1);
export const achievementMul = (s: GameState) => 1 + 0.02 * s.achievements.length;

export function routeContext(s: GameState): RouteContext {
  const ch = chapterOf(s), { upgrades: u } = s.run, L = s.laws;
  let feeMul = 1.3 ** u.bareme * 1.35 ** L.inertie * ch.moneyMul * universeMul(s) * achievementMul(s) * (1 + 0.1 * L.jurisprudence * s.chapter);
  let annoyMul = 1, walkCost = 1, timeMul = ch.timeMul * universeMul(s), photoMul = 1, cafeBoost = 1, dejaVu = 0.5 + 0.08 * L.dejavu;
  let corridorFee = u.couloir ? 0.25 * u.couloir * 1.12 ** u.couloir : 0;
  if (has(s, 'rectoverso')) { photoMul = 2; annoyMul *= 1.15; }
  if (has(s, 'numerisation')) feeMul *= 3;
  if (has(s, 'zeropapier')) { feeMul *= 1.5; annoyMul *= 1.2; timeMul *= 2; }
  if (has(s, 'canicule')) { feeMul *= 2; annoyMul *= 1.35; }
  if (has(s, 'moquette')) walkCost = 0.4;
  if (has(s, 'horaires')) timeMul *= 3;
  if (has(s, 'audit')) dejaVu = Math.min(1, dejaVu + 0.25);
  if (has(s, 'pontdemai')) { timeMul *= 4; feeMul *= 0.7; }
  if (has(s, 'cafegratuit')) cafeBoost = 3;
  if (has(s, 'signature')) corridorFee = (corridorFee + 0.5) * 3;
  return {
    rows: ch.rows, grid: s.run.grid, blocked: ch.blocked, rule: ch.rule, levels: s.run.levels,
    corridorFee, walkCost, annoyMul, dejaVu, plant: 0.25 + 0.05 * L.botanique, photoMul, feeMul, timeMul,
    crackKeep: Math.min(0.75, 0.04 * u.caisse + 0.06 * L.cautionnement), cafeBoost,
  };
}
export function maxRoute(s: GameState): number {
  return BASE_ROUTE + s.run.upgrades.reglement + s.laws.article + (has(s, 'zeropapier') ? 3 : 0);
}
export function maxPatience(s: GameState): number {
  return BASE_PATIENCE + 4 * s.run.upgrades.patience + 5 * s.laws.mobilier + (has(s, 'greve') ? 20 : 0);
}
export const OFFLINE_BASE_HOURS = 6;
export const offlineCapSeconds = (s: GameState) => (OFFLINE_BASE_HOURS + 3 * s.laws.heuressup) * 3600;

export function derive(s: GameState): Derived {
  const ctx = routeContext(s), { run } = s, u = run.upgrades;
  const route = run.route, patience = maxPatience(s);
  let arrivals = 0.5 * (1 + 0.35 * u.affluence) * 1.06 ** u.affluence * (1 + 0.25 * s.laws.fileunique);
  let rate = 1.2 * (1 + 0.35 * u.cadence) * 1.06 ** u.cadence;
  if (has(s, 'numerisation')) arrivals *= 0.5;
  if (has(s, 'journeeportes')) arrivals *= 2.5;
  if (has(s, 'greve')) rate *= 0.6;
  const visits = new Map<number, number>();
  for (const t of route) visits.set(t, (visits.get(t) ?? 0) + 1);
  let capacity = Infinity, bottleneck = -1;
  for (const [t, n] of visits) if (rate / n < capacity) { capacity = rate / n; bottleneck = t; }
  if (!route.length) capacity = 0;
  if (arrivals <= capacity) bottleneck = -1;
  const flow = Math.min(arrivals, capacity);

  const pool = VISITORS.filter((v) => v.chapter <= s.chapter);
  const total = pool.reduce((a, v) => a + v.weight, 0);
  const main = simulateRoute(ctx, route, patience);
  let valuePerVisitor = 0, minutesPerVisitor = 0, crackShare = 0;
  const outcomes: TypeOutcome[] = pool.map((v) => {
    const result = v.patience === 1 ? main : simulateRoute(ctx, route, patience * v.patience);
    const share = v.weight / total, value = result.value * v.pay, cracks = result.crackAt >= 0;
    valuePerVisitor += share * value; minutesPerVisitor += share * result.minutes;
    if (cracks) crackShare += share;
    return { id: v.id, share, result, value, cracks };
  });
  const valid = main.steps.length > 0;
  const income = valid ? flow * valuePerVisitor : 0;
  return {
    ctx, valid, patience, maxRoute: maxRoute(s), arrivals, capacity, flow: valid ? flow : 0, bottleneck, crackShare,
    main, outcomes, valuePerVisitor, minutesPerVisitor, income, minutesPerSec: valid ? flow * minutesPerVisitor : 0,
    tapValue: Math.max(1, income * 0.05 * (1 + 0.5 * s.laws.zele)),
  };
}

// ---------- time ----------
/** Advances the simulation by dt seconds. Mutates s. Pass the current derived numbers. */
export function advance(s: GameState, d: Derived, dt: number, offline = false): void {
  const r = s.run;
  let boosted = 0;
  if (!offline && r.zealLeft > 0) { boosted = Math.min(dt, r.zealLeft); r.zealLeft -= boosted; }
  if (!offline && r.zealLeft <= 0) r.zeal = Math.max(0, r.zeal - dt * 0.03);
  const eff = dt + boosted * (ZEAL_BOOST - 1);
  gain(s, d.income * eff);
  const min = d.minutesPerSec * eff;
  s.chapterMinutes += min; s.stats.minutes += min;
  s.stats.visitors += d.flow * eff; s.stats.cracks += d.flow * d.crackShare * eff;
  r.seconds += dt;
  if (!offline) s.stats.playSeconds += dt;
}
function gain(s: GameState, v: number) { s.run.money += v; s.run.earned += v; s.stats.earned += v; }

export interface OfflineReport { seconds: number; counted: number; money: number; minutes: number; visitors: number }
export function applyOffline(s: GameState, now: number): OfflineReport | null {
  const seconds = Math.max(0, (now - s.lastSeen) / 1000);
  s.lastSeen = now;
  if (seconds < 60) return null;
  const counted = Math.min(seconds, offlineCapSeconds(s));
  const before = { m: s.run.money, t: s.stats.minutes, v: s.stats.visitors };
  advance(s, derive(s), counted, true);
  return { seconds, counted, money: s.run.money - before.m, minutes: s.stats.minutes - before.t, visitors: s.stats.visitors - before.v };
}

// ---------- player actions (all mutate s, all return whether they applied) ----------
/** The player slams the stamp on a counter. Returns the money gained. */
export function tapStamp(s: GameState, d: Derived): number {
  s.stats.taps++;
  const v = d.tapValue;
  gain(s, v);
  const r = s.run;
  if (r.zealLeft <= 0) {
    r.zeal += 0.04;
    if (r.zeal >= 1) { r.zeal = 0; r.zealLeft = ZEAL_SECONDS + 2 * s.laws.zele; }
  }
  return v;
}
/** Catching the simplification inspector: 90 seconds of income, at least 25. */
export function catchInspector(s: GameState, d: Derived): number {
  const v = Math.max(25, d.income * 90);
  s.stats.inspectors++; gain(s, v);
  return v;
}

export const countRoom = (s: GameState, id: RoomId) => s.run.grid.reduce((n, t) => n + (t?.room === id ? 1 : 0), 0);
export const roomUnlocked = (s: GameState, id: RoomId) => ROOMS[id].chapter <= s.chapter || s.universe > 1;
export const roomCost = (s: GameState, id: RoomId) => Math.ceil(ROOMS[id].cost * ROOMS[id].growth ** countRoom(s, id) * chapterOf(s).costMul);
export const isFree = (s: GameState, tile: number) =>
  tile >= 0 && tile < s.run.grid.length && !s.run.grid[tile] && !chapterOf(s).blocked.includes(tile);

export function buyRoom(s: GameState, id: RoomId, tile: number): boolean {
  const c = roomCost(s, id);
  if (!roomUnlocked(s, id) || !isFree(s, tile) || s.run.money < c) return false;
  s.run.money -= c; s.run.grid[tile] = { room: id };
  return true;
}
/** Full refund of the last price paid for this type, so experimenting is free. */
export function sellRoom(s: GameState, tile: number): boolean {
  const t = s.run.grid[tile];
  if (!t) return false;
  s.run.grid[tile] = null;
  s.run.money += roomCost(s, t.room);
  s.run.route = cleanRoute(s, s.run.route.filter((x) => x !== tile));
  return true;
}
/** Moves a room; swaps when the target is occupied. The route follows the rooms. */
export function moveRoom(s: GameState, from: number, to: number): boolean {
  const g = s.run.grid;
  if (from === to || !g[from] || to < 0 || to >= g.length || chapterOf(s).blocked.includes(to)) return false;
  [g[from], g[to]] = [g[to], g[from]];
  s.run.route = cleanRoute(s, s.run.route.map((t) => (t === from ? to : t === to ? from : t)));
  return true;
}
/** Keeps only valid stops: existing, not passive, not twice in a row, within the length limit. */
export function cleanRoute(s: GameState, route: number[]): number[] {
  const out: number[] = [];
  for (const t of route) {
    const r = s.run.grid[t]?.room;
    if (!r || ROOMS[r].passive || out[out.length - 1] === t) continue;
    if (out.length < maxRoute(s)) out.push(t);
  }
  return out;
}
export function setRoute(s: GameState, route: number[]): void {
  s.run.route = cleanRoute(s, route);
  s.stats.longestRoute = Math.max(s.stats.longestRoute, s.run.route.length);
}

export const levelCost = (s: GameState, id: RoomId) =>
  Math.ceil(ROOMS[id].levelCost * ROOMS[id].levelGrowth ** (s.run.levels[id] - 1) * chapterOf(s).costMul);
export function buyLevel(s: GameState, id: RoomId): boolean {
  const c = levelCost(s, id);
  if (s.run.money < c || !countRoom(s, id) || !ROOMS[id].fee) return false;
  s.run.money -= c; s.run.levels[id]++;
  return true;
}
export const upgradeCost = (s: GameState, id: UpgradeId) =>
  Math.ceil(UPGRADES[id].cost * UPGRADES[id].growth ** s.run.upgrades[id] * chapterOf(s).costMul);
export function buyUpgrade(s: GameState, id: UpgradeId): boolean {
  const c = upgradeCost(s, id), def = UPGRADES[id];
  if (def.chapter > s.chapter || s.run.upgrades[id] >= def.max || s.run.money < c) return false;
  s.run.money -= c; s.run.upgrades[id]++;
  return true;
}
export const lawCost = (s: GameState, id: LawId) => Math.ceil(LAWS[id].cost * LAWS[id].growth ** s.laws[id]);
export function buyLaw(s: GameState, id: LawId): boolean {
  const c = lawCost(s, id), def = LAWS[id];
  if (def.chapter > s.chapter && s.universe === 1) return false;
  if (s.laws[id] >= def.max || s.cerfa < c) return false;
  s.cerfa -= c; s.laws[id]++;
  return true;
}

// ---------- prestige ----------
export const REFORM_MIN = 1e4;
export const cerfaGain = (s: GameState) =>
  s.run.earned < REFORM_MIN ? 0 : Math.floor((s.run.earned / REFORM_MIN) ** 0.22 * (1 + 0.5 * s.chapter));
export const canPromote = (s: GameState) => s.chapterMinutes >= chapterOf(s).goal;
export const canReform = (s: GameState) => cerfaGain(s) > 0 || canPromote(s);

/** Draws the decrees to choose from. Idempotent until the reform is enacted. */
export function rollOffer(s: GameState): DecreeId[] {
  if (s.offer.length) return s.offer;
  const pool = DECREES.filter((d) => !s.run.decrees.includes(d));
  const n = s.laws.quatrieme ? 4 : 3;
  while (s.offer.length < n && pool.length) s.offer.push(pool.splice(Math.floor(rand(s) * pool.length), 1)[0]);
  return s.offer;
}
/** Resets the run. With promote, moves up one chapter; in the last chapter it triggers the Big Bang. */
export function reform(s: GameState, decree: DecreeId | null, promote: boolean): 'reform' | 'promotion' | 'bigbang' | null {
  if (promote ? !canPromote(s) : cerfaGain(s) <= 0) return null;
  const gained = cerfaGain(s);
  s.cerfa += gained; s.cerfaTotal += gained; s.stats.reforms++;
  let kind: 'reform' | 'promotion' | 'bigbang' = 'reform';
  const old = s.run;
  if (promote) {
    s.chapterMinutes = 0;
    if (s.chapter === CHAPTERS.length - 1) { kind = 'bigbang'; s.ended = true; s.universe++; s.chapter = 0; }
    else { kind = 'promotion'; s.chapter++; }
  }
  s.run = newRun(s.chapter, s.laws, decree ? [decree] : []);
  s.offer = [];
  if (s.laws.plan && kind === 'reform') s.run.blueprint = { grid: old.grid.map((t) => t?.room ?? null), route: old.route };
  return kind;
}

/** Rebuilds as much of the remembered plan as money allows, cheapest first. Returns the number of rooms placed. */
export function applyBlueprint(s: GameState): number {
  const b = s.run.blueprint;
  if (!b) return 0;
  let n = 0;
  for (;;) {
    let best = -1, cost = Infinity;
    b.grid.forEach((id, i) => { if (id && isFree(s, i) && roomCost(s, id) < cost) { cost = roomCost(s, id); best = i; } });
    if (best < 0 || !buyRoom(s, b.grid[best]!, best)) break;
    n++;
  }
  if (n) setRoute(s, b.route);
  if (b.grid.every((id, i) => !id || s.run.grid[i])) {
    if (s.run.route.length >= cleanRoute({ ...s, run: { ...s.run } }, b.route).length && maxRoute(s) >= b.route.length) s.run.blueprint = undefined;
  }
  return n;
}
/** Law "adjoint": buys the cheapest level or upgrade when it costs under 10 % of the cash. */
export function adjointStep(s: GameState): boolean {
  if (!s.laws.adjoint) return false;
  let best: (() => boolean) | null = null, cost = s.run.money * 0.1;
  for (const id of ROOM_IDS) if (ROOMS[id].fee && countRoom(s, id) && levelCost(s, id) < cost) { cost = levelCost(s, id); best = () => buyLevel(s, id); }
  for (const id of UPGRADE_IDS) if (UPGRADES[id].chapter <= s.chapter && s.run.upgrades[id] < UPGRADES[id].max && upgradeCost(s, id) < cost) { cost = upgradeCost(s, id); best = () => buyUpgrade(s, id); }
  return best ? best() : false;
}
