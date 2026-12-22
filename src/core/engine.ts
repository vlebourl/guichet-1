import {
  CHAPTERS,
  COLS,
  CONSTANTS,
  CONSTANT_IDS,
  DECREES,
  LAWS,
  LAW_IDS,
  ROOMS,
  ROOM_IDS,
  SAVE_VERSION,
  PROJECTS,
  PROJECT_IDS,
  VISITORS,
} from './content';
import type {
  ConstantId,
  RuleId,
  DecreeId,
  Derived,
  GameState,
  LawId,
  RoomId,
  RouteContext,
  RouteResult,
  RunState,
  StepResult,
  TypeOutcome,
  ProjectId,
} from './types';

// Even at the largest price index a level quote must fit in a JS number.
export const MAX_LEVEL = 1800;
export const BASE_PATIENCE = 30;
export const ROUTE_SAFETY_LIMIT = 70;
// ---------- helpers ----------
const rec = <K extends string, V>(keys: readonly K[], v: V) => Object.fromEntries(keys.map((k) => [k, v])) as Record<K, V>;
// Beyond 50, grow the exponent logarithmically instead of hitting floating-point overflow.
const scale = (n: number) => (n <= 50 ? n : 50 + Math.log2(n - 49));
const age = (s: GameState) => scale(s.universe - 1);
// The price index follows mature universes, independently of purchases and resale.
const priceIndex = (s: GameState) => 4 ** Math.max(0, age(s) - 4);
export const chapterOf = (s: GameState) => {
  const ch = CHAPTERS[s.chapter];
  return s.universe <= 5 ? ch : { ...ch, costMul: ch.costMul * priceIndex(s) };
};
const has = (s: GameState, d: DecreeId) => s.run.decrees.includes(d);

/** Mulberry32 step: returns a number in [0,1) and advances s.seed. */
export function rand(s: { seed: number }): number {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const startingBudget = (laws: Record<LawId, number>) => (laws.budget ? 100 * 10 ** (laws.budget - 1) : 0);

export function newRun(_chapter: number, laws: Record<LawId, number>, decrees: DecreeId[] = []): RunState {
  const grid: RunState['grid'] = Array(COLS).fill(null);
  grid[0] = { room: 'guichet' };
  return {
    money: startingBudget(laws),
    earned: 0,
    seconds: 0,
    cols: 1,
    rows: 1,
    grid,
    route: [0],
    manual: false,
    agents: laws.plan,
    levels: { ...rec(ROOM_IDS, 0), guichet: 1 },
    projects: [],
    decrees,
  };
}

export function newGame(now: number, lang: 'fr' | 'en' = 'fr'): GameState {
  const laws = rec(LAW_IDS, 0);
  return {
    version: SAVE_VERSION,
    run: newRun(0, laws),
    chapter: 0,
    chapterMinutes: 0,
    universe: 1,
    ended: false,
    cerfa: 0,
    cerfaTotal: 0,
    laws,
    quanta: 0,
    quantaTotal: 0,
    constants: rec(CONSTANT_IDS, 0),
    offer: [],
    achievements: [],
    daily: [],
    seen: [],
    stats: {
      earned: 0,
      minutes: 0,
      visitors: 0,
      cracks: 0,
      taps: 0,
      inspectors: 0,
      reforms: 0,
      playSeconds: 0,
      longestRoute: 0,
    },
    settings: { lang, sound: 0.7, music: 0.35, haptics: true, reducedMotion: false, dark: false },
    lastSeen: now,
    seed: (now ^ 0x9e3779b9) | 0,
  };
}

// ---------- geometry ----------
export const rowOf = (i: number) => Math.floor(i / COLS);
export const colOf = (i: number) => i % COLS;
/** Tile index, or -1 for the entrance (above the top-left cell) and -2 for the exit (below the bottom-right cell). */
export function cell(i: number, rows: number, cols = COLS): [col: number, row: number] {
  return i === -1 ? [0, -1] : i === -2 ? [cols - 1, rows] : [colOf(i), rowOf(i)];
}
const ruleIs = (ctx: Pick<RouteContext, 'rule' | 'extraRule'>, id: RuleId) => ctx.rule === id || ctx.extraRule === id;
export function walk(
  a: number,
  b: number,
  ctx: Pick<RouteContext, 'rows' | 'rule' | 'extraRule'> & { cols?: number }
): { h: number; v: number } {
  const [ax, ay] = cell(a, ctx.rows, ctx.cols),
    [bx, by] = cell(b, ctx.rows, ctx.cols);
  let h = Math.abs(ax - bx),
    v = Math.abs(ay - by);
  if (ruleIs(ctx, 'vide') && a >= 0 && b >= 0) {
    h = Math.min(h, (ctx.cols ?? COLS) - h);
    v = Math.min(v, ctx.rows - v);
  }
  return { h, v };
}
export function neighbours(i: number, rows: number, cols = COLS): number[] {
  const c = colOf(i),
    r = rowOf(i),
    out: number[] = [];
  if (c > 0) out.push(i - 1);
  if (c < cols - 1) out.push(i + 1);
  if (r > 0) out.push(i - COLS);
  if (r < rows - 1) out.push(i + COLS);
  return out;
}

// ---------- the heart of the game: one visitor walks the route ----------
export function levelMul(lvl: number): number {
  const n = Math.min(MAX_LEVEL, lvl);
  return n * (n < 10 ? 1 : n < 25 ? 2 : 4 * 2 ** Math.floor(Math.log2(n / 25)));
}

export function simulateRoute(ctx: RouteContext, route: number[], patienceMax: number): RouteResult {
  return walkVisitors(ctx, route, [patienceMax])[0];
}

// The drawing, stamps, tariff ladder and dossier are identical for every
// visitor. Walk them once per drawing, even when quoting a whole catalogue.
function walkVisitors(ctx: RouteContext, route: number[], patience: number[], details = true): RouteResult[] {
  const people: RouteResult[] = patience.map((max) => {
    const p = Number.isFinite(max) && max > 0 ? max : 0;
    return { steps: [], crackAt: -1, value: 0, minutes: 0, patienceLeft: p, patienceMax: p };
  });
  const previous = patience.map(() => 0);
  let m = 1,
    prev = -1,
    prevRoom: RoomId | null = null,
    index = 0;
  let calm = false,
    twice = false,
    freeWalk = false,
    fullTariff = false;
  const seen = new Map<number, number>();
  const kinds = new Set<RoomId>();
  // Duplicate offices share a tariff ladder. Revisiting the same tile keeps
  // its tariff and is subject to the separate déjà-vu or loop rule.
  const tariffs: number[] = [];
  const nextTariff: Partial<Record<RoomId, number>> = {};
  function crack(person: RouteResult) {
    person.patienceLeft = 0;
    person.value *= ctx.crackKeep;
    person.crackAt = index;
  }
  const go = (to: number): { cost: number; dist: number; pay: number } => {
    const { h, v } = walk(prev, to, ctx);
    const stairs = ruleIs(ctx, 'escaliers');
    const cost = freeWalk ? 0 : (h + v * (stairs ? 2 : 1)) * ctx.walkCost;
    if (stairs) m += v * 0.05;
    const dist = h + v;
    return { cost, dist, pay: dist * ctx.corridorFee * ctx.feeMul * m };
  };

  for (let i = 0; i < route.length; i++) {
    const tile = route[i],
      id = ctx.grid[tile]?.room;
    if (
      !Number.isInteger(tile) ||
      !id ||
      !Object.hasOwn(ROOMS, id) ||
      ROOMS[id].passive ||
      prev === tile ||
      ctx.blocked.includes(tile)
    )
      continue;
    const def = ROOMS[id];
    const w = go(tile);
    freeWalk = false;
    const walkingThickness = m;
    const before = seen.get(tile) ?? 0;
    const loop = ruleIs(ctx, 'boucle');
    const dv = loop ? 1 + 0.25 * before : ctx.dejaVu ** before;
    const novel = !kinds.has(id);
    let note: StepResult['note'] = before && !loop ? 'dejavu' : undefined;

    // A38 wants four different services already stamped.
    const refused = id === 'a38' && kinds.size < 4;

    if (tariffs[tile] === undefined) {
      tariffs[tile] = nextTariff[id] ?? 1;
      nextTariff[id] = tariffs[tile] / 2;
    }
    let plants = 0;
    for (const n of neighbours(tile, ctx.rows, ctx.cols)) if (ctx.grid[n]?.room === 'plante') plants++;
    const relief = loop ? 0.5 ** before : dv;
    let annoyance = 0;
    if (def.annoy < 0) annoyance = def.annoy * (id === 'cafe' ? ctx.cafeBoost : 1) * relief;
    else if (!calm) {
      annoyance = def.annoy * ctx.annoyMul * (1 - ctx.plant) ** plants;
      if (!loop) annoyance *= 1 + 0.5 * before;
      if (refused) annoyance *= 2;
      if (ruleIs(ctx, 'vide')) annoyance *= 1.5;
    }

    let fee = def.fee * levelMul(ctx.levels[id]);
    if (id === 'identite') fee *= 1 + 0.2 * index;
    if (id === 'archives') fee *= Math.max(1, kinds.size);
    if (refused) {
      fee = 0;
      note = 'refused';
    }
    if (ruleIs(ctx, 'norme')) {
      if (id === prevRoom) {
        fee = 0;
        note = 'norme';
      } else if (novel) {
        m *= 1.12;
        note ??= 'nouveau';
      }
    }
    const normal = note !== 'norme';
    const doubled = twice && id !== 'commission';
    if (doubled) {
      twice = false;
      note ??= 'doubled';
    }
    if (ruleIs(ctx, 'veto')) {
      if (index % 4 === 3) note = 'veto';
      else if (index % 4 === 0 && index > 0) note = 'afterveto';
    }
    const thickness = m;
    const growth = tariffs[tile] * relief;
    const duplicate = fullTariff ? 1 : ctx.dejaVu ** -Math.log2(tariffs[tile]);
    const neighbouringBonus = 1 + (0.15 + 0.001 * Math.max(0, ctx.levels.plante - 1)) * plants;
    m = (m + def.thick * growth) * (1 + (def.thickMul - 1) * growth * (id === 'photocopieuse' ? ctx.photoMul : 1));
    for (let k = 0; k < people.length; k++) {
      const person = people[k];
      if (person.crackAt >= 0) continue;
      person.value += w.pay;
      person.minutes += w.dist * 2 * ctx.timeMul;
      person.patienceLeft -= w.cost;
      // A café cannot revive someone who gave up in the corridor.
      const arrived = person.patienceLeft > 0;
      let pay = 0;
      if (arrived) {
        person.patienceLeft = Math.min(person.patienceMax, person.patienceLeft - annoyance);
        let price = fee;
        if (id === 'reclamations') price *= 1 + 5 * (1 - Math.max(0, person.patienceLeft) / person.patienceMax);
        pay = price * ctx.feeMul * thickness * dv;
        if (id === 'temps' && normal && prevRoom !== 'temps' && !before) pay += previous[k] * dv;
        if (id === 'a38' && novel && !refused && normal) pay += 0.4 * person.value * dv;
        if (id === 'archives' && novel && normal) pay += 0.04 * kinds.size * person.value * dv;
        pay *= duplicate * neighbouringBonus;
        if (doubled) pay *= 2;
        if (note === 'veto') pay = 0;
        if (note === 'afterveto') pay *= 3;
        person.value += pay;
        previous[k] = pay;
        person.minutes += def.minutes * Math.sqrt(thickness) * dv * ctx.timeMul;
      }
      if (person.patienceLeft <= 0) crack(person);
      if (details)
        person.steps.push({
          tile,
          room: id,
          patience: person.patienceLeft,
          pay,
          corridor: w.pay,
          thickness: arrived ? m : walkingThickness,
          minutes: person.minutes,
          dist: w.dist,
          seenBefore: before,
          note: arrived ? note : undefined,
        });
    }
    calm = id === 'cafe';
    if (id === 'commission') twice = true;
    if (id === 'tube') freeWalk = true;
    seen.set(tile, before + 1);
    if (id === 'derogation') {
      fullTariff = true;
      for (const t of seen.keys()) if (ctx.grid[t]?.room !== 'derogation') seen.delete(t);
    }
    if (!refused) kinds.add(id);

    prev = tile;
    prevRoom = id;
    index++;
  }
  if (!index) return people;
  const w = go(-2);
  for (const person of people) {
    if (person.crackAt >= 0) continue;
    person.patienceLeft -= w.cost;
    person.value += w.pay;
    person.minutes += w.dist * 2 * ctx.timeMul;
    if (person.patienceLeft <= 0) crack(person);
  }
  return people;
}

// ---------- derived numbers ----------
const foreign: RuleId[] = ['escaliers', 'norme', 'veto', 'vide', 'boucle'];
export function extraRuleOf(universe: number, rule?: RuleId): RuleId | undefined {
  if (universe < 2) return undefined;
  const i = (universe - 2) % foreign.length;
  return foreign[i] === rule ? foreign[(i + 1) % foreign.length] : foreign[i];
}
// A player who spent all their quanta on one constant can still catch up.
// Below the universal baseline, the unpaid part has diminishing penalties.
function exponent(s: GameState, n: number) {
  const gap = age(s) - scale(n);
  return gap <= 1 ? scale(n) : age(s) - 2 + 1 / gap;
}
export const universeMul = (s: GameState) => 2 ** exponent(s, s.constants.planck);
export const goalOf = (s: GameState) => chapterOf(s).goal * 10 ** age(s);
export const achievementMul = (s: GameState) => 1 + 0.02 * s.achievements.length;

export function routeContext(s: GameState): RouteContext {
  const ch = chapterOf(s),
    L = s.laws;
  let feeMul =
    1.35 ** L.inertie *
    ch.moneyMul *
    universeMul(s) *
    (1 + 0.5 * Math.min(10, s.cerfaTotal)) *
    achievementMul(s) *
    (1 + 0.1 * L.jurisprudence * s.chapter);
  let annoyMul = 1,
    walkCost = 1,
    timeMul = ch.timeMul * 2 ** age(s) * 2.5 ** exponent(s, s.constants.entropie),
    photoMul = 1,
    cafeBoost = 1,
    dejaVu = 0.5 + 0.08 * L.dejavu;
  let corridorFee = 0,
    keep = 0.06 * L.cautionnement;
  for (const id of s.run.projects) {
    const { effect, amount } = PROJECTS[id];
    switch (effect) {
      case 'fee':
        feeMul *= amount;
        break;
      case 'minutes':
        timeMul *= amount;
        break;
      case 'calm':
        annoyMul *= amount;
        break;
      case 'walk':
        walkCost *= amount;
        break;
      case 'corridor':
        corridorFee += amount;
        break;
      case 'keep':
        keep += amount;
        break;
      case 'photo':
        photoMul += amount * 2;
        break;
    }
  }
  if (has(s, 'rectoverso')) {
    photoMul += 1;
    annoyMul *= 1.15;
  }
  if (has(s, 'numerisation')) feeMul *= 3;
  if (has(s, 'zeropapier')) {
    feeMul *= 1.5;
    annoyMul *= 1.2;
    timeMul *= 2;
  }
  if (has(s, 'canicule')) {
    feeMul *= 2;
    annoyMul *= 1.35;
  }
  if (has(s, 'moquette')) walkCost *= 0.4;
  if (has(s, 'horaires')) timeMul *= 3;
  if (has(s, 'audit')) dejaVu = Math.min(1, dejaVu + 0.25);
  if (has(s, 'pontdemai')) {
    timeMul *= 4;
    feeMul *= 0.7;
  }
  if (has(s, 'cafegratuit')) cafeBoost = 3;
  if (has(s, 'signature')) corridorFee = (corridorFee + 0.5) * 3;
  return {
    cols: s.run.cols,
    rows: s.run.rows,
    grid: s.run.grid,
    blocked: ch.blocked,
    rule: ch.rule,
    extraRule: extraRuleOf(s.universe, ch.rule),
    levels: s.run.levels,
    corridorFee,
    walkCost,
    annoyMul,
    dejaVu,
    plant: 0.25 + 0.05 * L.botanique,
    photoMul,
    feeMul,
    timeMul,
    crackKeep: Math.min(0.75, keep),
    cafeBoost,
  };
}
export const maxRoute = (_s: GameState) => ROUTE_SAFETY_LIMIT;
export function maxPatience(s: GameState) {
  return (
    BASE_PATIENCE +
    s.run.projects.reduce((v, k) => v + (PROJECTS[k].effect === 'patience' ? PROJECTS[k].amount : 0), 0) +
    2 * s.laws.mobilier +
    3 * s.laws.article +
    4 * s.constants.gravitation +
    (has(s, 'greve') ? 20 : 0)
  );
}
export function stampCount(s: GameState) {
  return (s.run.projects.includes('quintuple') ? 5 : s.run.projects.includes('double') ? 2 : 1) + s.laws.zele;
}
export const OFFLINE_RATE = 0.13;
export const OFFLINE_BASE_HOURS = 6;
export const offlineCapSeconds = (s: GameState) => (OFFLINE_BASE_HOURS + 3 * s.laws.heuressup) * 3600;

export function derive(s: GameState): Derived {
  const ctx = routeContext(s);
  const route = cleanRoute(s, s.run.route),
    patience = maxPatience(s);
  let flow = s.run.agents * 0.6 * (1 + 0.25 * s.laws.fileunique) * 2 ** exponent(s, s.constants.lumiere);
  if (has(s, 'numerisation')) flow *= 0.5;
  if (has(s, 'journeeportes')) flow *= 2.5;
  if (has(s, 'greve')) flow *= 0.6;
  const limited = s.seen.includes('patience');
  const pool = limited ? VISITORS.filter((v) => v.chapter <= s.chapter) : VISITORS.slice(0, 1);
  const total = pool.reduce((a, v) => a + v.weight, 0);
  const results = walkVisitors(
    ctx,
    route,
    pool.map((v) => (limited ? patience * v.patience : 1e6))
  );
  const main = results[0];
  let valuePerVisitor = 0,
    minutesPerVisitor = 0,
    crackShare = 0;
  const outcomes: TypeOutcome[] = pool.map((v, i) => {
    const result = results[i];
    const share = v.weight / total,
      value = result.value * v.pay,
      cracks = result.crackAt >= 0;
    valuePerVisitor += share * value;
    // Abandoned applications count for half their elapsed time in the campaign.
    minutesPerVisitor += share * result.minutes * (cracks ? 0.5 : 1);
    if (cracks) crackShare += share;
    return { id: v.id, share, result, value, cracks };
  });
  if (s.run.manual && s.stats.reforms >= 2 && route.length) {
    // Smooth only the exceptional part of the manual bonus. The same
    // building, team and projects are the reference, with no mutable cache.
    const suggested = { ...s, stats: { ...s.stats }, run: { ...s.run, manual: false } };
    tracePlan(suggested);
    const auto = derive(suggested);
    const ratio = (raw: number, reference: number) => {
      if (raw <= 1.25 * reference || !reference) return 1;
      const excess = raw / reference - 1.25;
      return ((1.25 + (0.15 * excess) / (excess + 0.15)) * reference) / raw;
    };
    const fees = ratio(valuePerVisitor, auto.valuePerVisitor);
    const minutes = ratio(minutesPerVisitor, auto.minutesPerVisitor);
    valuePerVisitor *= fees;
    minutesPerVisitor *= minutes;
    for (const outcome of outcomes) {
      outcome.value *= fees;
      outcome.result.value *= fees;
      outcome.result.minutes *= minutes;
      for (const step of outcome.result.steps) {
        step.pay *= fees;
        step.corridor *= fees;
        step.minutes *= minutes;
      }
    }
  }
  const valid = main.steps.length > 0;
  const income = valid ? flow * valuePerVisitor : 0;
  return {
    ctx,
    valid,
    patience,
    maxRoute: maxRoute(s),
    arrivals: flow,
    capacity: flow,
    flow: valid ? flow : 0,
    bottleneck: -1,
    crackShare,
    main,
    outcomes,
    valuePerVisitor,
    minutesPerVisitor,
    income,
    minutesPerSec: valid ? flow * minutesPerVisitor : 0,
    tapValue: valuePerVisitor * stampCount(s),
  };
}

// ---------- time ----------
/** Advances the simulation by dt seconds. Mutates s. Pass the current derived numbers. */
export function advance(s: GameState, d: Derived, dt: number, offline = false): void {
  if (!Number.isFinite(dt) || dt <= 0 || !Number.isFinite(d.income * dt) || !Number.isFinite(d.minutesPerSec * dt)) return;
  const r = s.run,
    eff = offline ? dt * OFFLINE_RATE : dt;
  gain(s, d.income * eff);
  const min = d.minutesPerSec * eff;
  s.chapterMinutes += min;
  s.stats.minutes += min;
  s.stats.visitors += d.flow * eff;
  s.stats.cracks += d.flow * d.crackShare * eff;
  r.seconds += dt;
  if (!offline) s.stats.playSeconds += dt;
}
function gain(s: GameState, v: number) {
  s.run.money += v;
  s.run.earned += v;
  s.stats.earned += v;
}

export interface OfflineReport {
  seconds: number;
  counted: number;
  money: number;
  minutes: number;
  visitors: number;
}
export function applyOffline(s: GameState, now: number): OfflineReport | null {
  if (!Number.isFinite(now) || now <= s.lastSeen) return null;
  const seconds = (now - s.lastSeen) / 1000;
  s.lastSeen = now;
  if (seconds < 60) return null;
  const counted = Math.min(seconds, offlineCapSeconds(s));
  const before = { m: s.run.money, t: s.stats.minutes, v: s.stats.visitors };
  advance(s, derive(s), counted, true);
  return {
    seconds,
    counted,
    money: s.run.money - before.m,
    minutes: s.stats.minutes - before.t,
    visitors: s.stats.visitors - before.v,
  };
}

// ---------- player actions (all mutate s, all return whether they applied) ----------
/** The player slams the stamp on a counter. Returns the money gained. */
export function tapStamp(s: GameState, d: Derived): number {
  if (!d.valid || !Number.isFinite(d.tapValue)) return 0;
  s.stats.taps++;
  const v = d.tapValue;
  gain(s, v);
  const visitors = stampCount(s),
    minutes = d.minutesPerVisitor * visitors;
  s.stats.visitors += visitors;
  s.stats.cracks += visitors * d.crackShare;
  s.stats.minutes += minutes;
  s.chapterMinutes += minutes;
  return v;
}
/** Catching the simplification inspector: 90 seconds of income, at least 25. */
export function catchInspector(s: GameState, d: Derived): number {
  if (!s.seen.includes('inspector') || !d.valid || !Number.isFinite(d.income)) return 0;
  const v = Math.max(25, d.income * 90);
  s.stats.inspectors++;
  gain(s, v);
  return v;
}

export const countRoom = (s: GameState, id: RoomId) => s.run.grid.reduce((n, t) => n + (t?.room === id ? 1 : 0), 0);
/** One stop per cell. The loop chapter allows a second pass. */
export function cleanRoute(s: GameState, route: number[]): number[] {
  const out: number[] = [];
  const ch = chapterOf(s),
    loop = ch.rule === 'boucle' || extraRuleOf(s.universe, ch.rule) === 'boucle';
  const visits = new Uint8Array(s.run.grid.length);
  for (const t of route) {
    const r = s.run.grid[t]?.room;
    if (
      !Number.isInteger(t) ||
      !r ||
      !Object.hasOwn(ROOMS, r) ||
      chapterOf(s).blocked.includes(t) ||
      ROOMS[r].passive ||
      out[out.length - 1] === t
    )
      continue;
    if (visits[t] >= (loop ? 2 : 1)) continue;
    visits[t]++;
    out.push(t);
  }
  return out;
}
export function setRoute(s: GameState, route: number[]): void {
  s.run.route = cleanRoute(s, route);
  s.stats.longestRoute = Math.max(s.stats.longestRoute, s.run.route.length);
}

export const lawCost = (s: GameState, id: LawId) => Math.ceil(LAWS[id].cost * LAWS[id].growth ** s.laws[id]);
export function buyLaw(s: GameState, id: LawId): boolean {
  if (!Object.hasOwn(LAWS, id) || !visibleLaws(s).includes(id)) return false;
  const c = lawCost(s, id),
    def = LAWS[id];
  if (def.chapter > s.chapter && s.universe === 1) return false;
  if (s.laws[id] >= def.max || !(s.cerfa >= c && Number.isFinite(c))) return false;
  const before = startingBudget(s.laws);
  s.cerfa -= c;
  s.laws[id]++;
  // The credit is paid at once, so this law is never a wasted choice.
  s.run.money += startingBudget(s.laws) - before;
  return true;
}

// ---------- prestige ----------
export function constantCost(s: GameState, id: ConstantId): number {
  const d = CONSTANTS[id],
    n = s.constants[id];
  return Math.ceil(d.cost * d.growth ** scale(n));
}
export function buyConstant(s: GameState, id: ConstantId): boolean {
  if (!Object.hasOwn(CONSTANTS, id) || s.constants[id] >= CONSTANTS[id].max) return false;
  const cost = constantCost(s, id);
  if (!(s.quanta >= cost) || !Number.isSafeInteger(s.constants[id] + 1)) return false;
  s.quanta -= cost;
  s.constants[id]++;
  // Bought before the new universe has started: its opening conditions apply at once.
  const untouched =
    s.universe > 1 &&
    !s.run.earned &&
    !s.chapterMinutes &&
    !s.cerfaTotal &&
    !s.run.agents &&
    s.run.levels.guichet === 1 &&
    !s.run.projects.length &&
    s.run.grid.filter(Boolean).length === 1;
  if (untouched && (id === 'raccourci' || id === 'vide')) {
    s.chapter = Math.min(CHAPTERS.length - 1, s.constants.raccourci);
    openRun(s, []);
  }
  return true;
}
function openRun(s: GameState, decrees: DecreeId[]): void {
  s.run = newRun(s.chapter, s.laws, decrees);
  s.run.money = (s.run.money + 24) * 10 ** s.constants.vide * priceIndex(s);
}
export const quantaGain = (s: GameState) => Math.floor(10 * 2 ** age(s));
export const REFORM_MIN = 1.6e9;
export const reformMin = (s: GameState) => REFORM_MIN * priceIndex(s);
export const cerfaGain = (s: GameState) =>
  !s.seen.includes('reform') || s.run.earned < reformMin(s)
    ? 0
    : Math.floor(
        (3 + (s.run.earned / (1e10 * priceIndex(s))) ** 0.22) * (1 + 0.5 * s.chapter) * (1 + 0.5 * s.constants.inflation)
      );
export const canPromote = (s: GameState) => s.stats.reforms >= 3 && s.chapterMinutes >= goalOf(s);
export const canReform = (s: GameState) => cerfaGain(s) > 0 || canPromote(s);

/** Draws the decrees to choose from. Idempotent until the reform is enacted. */
export function rollOffer(s: GameState): DecreeId[] {
  if (s.stats.reforms < 2) return [];
  if (s.offer.length) return [...s.offer];
  const pool = DECREES.filter((d) => !s.run.decrees.includes(d));
  const n = s.laws.quatrieme ? 4 : 3;
  while (s.offer.length < n && pool.length) s.offer.push(pool.splice(Math.floor(rand(s) * pool.length), 1)[0]);
  return [...s.offer];
}
/** Resets the run. With promote, moves up one chapter; in the last chapter it triggers the Big Bang. */
export function reform(
  s: GameState,
  decree: DecreeId | DecreeId[] | null,
  promote: boolean
): 'reform' | 'promotion' | 'bigbang' | null {
  if (promote ? !canPromote(s) : cerfaGain(s) <= 0) return null;
  const choices = Array.isArray(decree) ? [...decree] : decree === null ? [] : [decree];
  if (
    (s.stats.reforms < 2 && choices.length) ||
    choices.length > 1 + s.constants.hasard ||
    new Set(choices).size !== choices.length ||
    choices.some((d) => !DECREES.includes(d) || !s.offer.includes(d))
  )
    return null;
  const gained = cerfaGain(s);
  s.cerfa += gained;
  s.cerfaTotal += gained;
  s.stats.reforms++;
  let kind: 'reform' | 'promotion' | 'bigbang' = 'reform';

  if (promote) {
    s.chapterMinutes = 0;
    if (s.chapter === CHAPTERS.length - 1) {
      kind = 'bigbang';
      const reward = quantaGain(s);
      s.quanta += reward;
      s.quantaTotal += reward;
      s.ended = true;
      s.universe++;
      s.chapter = s.constants.raccourci;
      s.laws = rec(LAW_IDS, 0);
      s.cerfa = s.cerfaTotal = 0;
      choices.length = 0;
    } else {
      kind = 'promotion';
      s.chapter++;
    }
  }
  openRun(s, choices);
  s.offer = [];
  return kind;
}

// ---------- automatic building ----------
const routeOrder: RoomId[] = [
  'photocopieuse',
  'cafe',
  'guichet',
  'attente',
  'tube',
  'identite',
  'reclamations',
  'a38',
  'ferme',
  'archives',
  'commission',
  'temps',
  'derogation',
];
function copies(id: RoomId, level: number) {
  if (!level) return 0;
  if (id === 'plante') return 1 + Number(level >= 10) + Number(level >= 25) + Number(level >= 50);
  return 1 + Number(level >= (id === 'guichet' ? 5 : 50));
}
const sizes = [
  [1, 1],
  [2, 1],
  [3, 1],
  [3, 2],
  [4, 3],
  [5, 4],
];
/** Preserve every existing cell. Only new counters take the next free space. */
export function arrange(s: GameState) {
  const r = s.run,
    ch = chapterOf(s),
    blocked = ch.blocked;
  const cells = ROOM_IDS.reduce((n, id) => n + copies(id, r.levels[id]), 0);
  const [cols, rows] = sizes.find(
    ([w, h]) => w * h - blocked.filter((t) => rowOf(t) < h && colOf(t) < w).length >= cells
  ) ?? [COLS, Math.max(ch.rows, Math.ceil((cells + blocked.length) / COLS))];
  r.cols = cols;
  r.rows = rows;
  r.grid = Array.from({ length: rows * COLS }, (_, i) =>
    colOf(i) < cols && !blocked.includes(i) ? (r.grid[i] ?? null) : null
  );
  const left = rec(ROOM_IDS, 0);
  for (const id of ROOM_IDS) left[id] = copies(id, r.levels[id]);
  r.grid = r.grid.map((t) => {
    if (!t || !left[t.room]) return null;
    left[t.room]--;
    return t;
  });
  for (const id of ROOM_IDS) {
    let missing = left[id];
    while (missing-- > 0) {
      const index = r.grid.findIndex((t, i) => !t && colOf(i) < cols && !blocked.includes(i));
      if (index < 0) break;
      r.grid[index] = { room: id };
    }
  }
}
function tracePlan(s: GameState) {
  const r = s.run;
  const stops = routeOrder.flatMap((id) => r.grid.flatMap((t, i) => (t?.room === id ? [i] : [])));
  const order = stops.filter((t, i) => !i || r.grid[t]!.room !== r.grid[stops[i - 1]]!.room);
  const extra = stops.filter((t) => !order.includes(t));
  let best = order,
    high = -1,
    losses = 1;
  function consider(route: number[]) {
    r.route = route;
    const d = derive(s);
    // Compare receipts for one person even before the first hire.
    const utility = d.crackShare > 0.35 ? -d.crackShare : d.valuePerVisitor;
    if (utility > high) {
      high = utility;
      best = route;
      losses = d.crackShare;
    }
  }
  consider(order);
  if (extra.length) {
    consider(stops);
    consider([...order, ...extra]);
  }
  if (s.chapter > 0 || s.universe > 1 || losses > 0.35) {
    // Put the tiring closed counter just after coffee and send the
    // commission on to the most expensive stamp. Protect against vetoes.
    const preferred: RoomId[] = [
      'photocopieuse',
      'cafe',
      'ferme',
      'guichet',
      'attente',
      'tube',
      'identite',
      'reclamations',
      'a38',
      'commission',
      'archives',
      'temps',
      'derogation',
    ];
    const sorted = order.slice().sort((a, b) => preferred.indexOf(r.grid[a]!.room) - preferred.indexOf(r.grid[b]!.room));
    consider(sorted);
    consider([...sorted, ...extra]);
    if (ruleIs(routeContext(s), 'veto')) {
      for (let i = 1; i <= 3; i++) consider([...sorted.slice(i), ...sorted.slice(0, i)]);
    }
    if (losses > 0.35) {
      // Try omitting long walks before settling for a short circuit.
      for (let i = 0; i < sorted.length; i++) consider(sorted.filter((_, k) => k !== i));
      for (let i = sorted.length - 1; i > 0 && losses > 0.35; i--) consider(sorted.slice(0, i));
    }
  }
  setRoute(s, best);
}
export function autoPlan(s: GameState) {
  s.run.manual = false;
  arrange(s);
  tracePlan(s);
}
export function setManual(s: GameState, on: boolean): boolean {
  if (on && s.stats.reforms < 2) return false;
  if (on) s.run.manual = true;
  else autoPlan(s);
  return true;
}
export function patienceUse(s: GameState) {
  const d = derive(s);
  return { used: Math.max(0, d.main.patienceMax - d.main.patienceLeft), max: d.patience };
}

// ---------- one button per purchase ----------
function series(start: number, growth: number, n: number, offset: number) {
  if (!Number.isInteger(n) || n <= 0 || n > MAX_LEVEL) return Infinity;
  let amount = 0;
  for (let i = 0; i < n; i++) amount += Math.ceil(start * growth ** (i + offset));
  return amount;
}
export function agentCost(s: GameState, n = 1) {
  return s.run.agents + n > MAX_LEVEL ? Infinity : series(24 * priceIndex(s), 1.19, n, s.run.agents);
}
export function serviceCost(s: GameState, id: RoomId, n = 1) {
  const l = s.run.levels[id],
    def = ROOMS[id];
  if (!Number.isInteger(n) || n < 1 || l + n > MAX_LEVEL) return Infinity;
  const base = l === 0 ? Math.ceil(def.cost * priceIndex(s)) : 0;
  if (!l && n === 1) return base;
  return base + series(def.levelCost * priceIndex(s), def.levelGrowth, n - Number(!l), Math.max(0, l - 1));
}
export const projectCost = (s: GameState, id: ProjectId) => Math.ceil(PROJECTS[id].cost * priceIndex(s));
export const roomUnlocked = (s: GameState, id: RoomId) =>
  (ROOMS[id].chapter <= s.chapter || s.universe > 1) && s.seen.includes('room.' + id);
export function visibleServices(s: GameState) {
  return ROOM_IDS.filter((id) => roomUnlocked(s, id)).sort(
    (a, b) => s.seen.indexOf('room.' + a) - s.seen.indexOf('room.' + b)
  );
}
export function visibleProjects(s: GameState): ProjectId[] {
  if (!s.seen.includes('projects')) return [];
  return PROJECT_IDS.filter(
    (id) =>
      PROJECTS[id].chapter <= s.chapter &&
      s.stats.playSeconds >= PROJECTS[id].seconds &&
      (id === 'double' || s.seen.includes('room.attente')) &&
      !s.run.projects.includes(id)
  ).slice(0, s.stats.reforms ? 3 : 1);
}
export function visibleLaws(s: GameState): LawId[] {
  if (!s.stats.reforms) return [];
  if (s.stats.reforms === 1) return LAW_IDS.some((k) => s.laws[k]) ? [] : ['inertie', 'mobilier', 'budget'];
  return LAW_IDS.filter((id) => (LAWS[id].chapter <= s.chapter || s.universe > 1) && s.laws[id] < LAWS[id].max)
    .sort((a, b) => lawCost(s, a) - lawCost(s, b))
    .slice(0, 3);
}
function spend(s: GameState, cost: number) {
  if (!Number.isFinite(cost) || cost < 0 || !(s.run.money >= cost)) return false;
  s.run.money -= cost;
  return true;
}
export function buyAgent(s: GameState, n = 1): boolean {
  if (!s.seen.includes('agents') || !spend(s, agentCost(s, n))) return false;
  s.run.agents += n;
  return true;
}
export function buyService(s: GameState, id: RoomId, n = 1): boolean {
  if (!Object.hasOwn(ROOMS, id) || !roomUnlocked(s, id) || !spend(s, serviceCost(s, id, n))) return false;
  const r = s.run,
    was = copies(id, r.levels[id]);
  r.levels[id] += n;
  if (copies(id, r.levels[id]) !== was) {
    arrange(s);
    if (!r.manual) tracePlan(s);
  }
  return true;
}
export function buyProject(s: GameState, id: ProjectId): boolean {
  if (!visibleProjects(s).includes(id) || !spend(s, projectCost(s, id))) return false;
  s.run.projects.push(id);
  if (!s.run.manual) tracePlan(s);
  return true;
}
export function adjointStep(s: GameState): boolean {
  if (!s.laws.adjoint) return false;
  let cost = agentCost(s),
    best: RoomId | undefined;
  for (const id of visibleServices(s)) {
    const c = serviceCost(s, id);
    if (c < cost) {
      best = id;
      cost = c;
    }
  }
  return cost < s.run.money * 0.1 && (best ? buyService(s, best) : buyAgent(s));
}
export type Purchase =
  | { kind: 'agent'; n?: number }
  | { kind: 'service'; id: RoomId; n?: number }
  | { kind: 'project'; id: ProjectId }
  | { kind: 'law'; id: LawId };
export function gainOf(s: GameState, a: Purchase) {
  const base = derive(s);
  const r = s.run;
  const copy = {
    ...s,
    cerfa: Number.MAX_VALUE,
    laws: { ...s.laws },
    stats: { ...s.stats },
    run: { ...r, money: Number.MAX_VALUE, grid: [...r.grid], levels: { ...r.levels }, projects: [...r.projects] },
  };
  const ok =
    a.kind === 'agent'
      ? buyAgent(copy, a.n)
      : a.kind === 'service'
        ? buyService(copy, a.id, a.n)
        : a.kind === 'project'
          ? buyProject(copy, a.id)
          : buyLaw(copy, a.id);
  const d = ok ? derive(copy) : base;
  return { valuePerVisitor: d.valuePerVisitor - base.valuePerVisitor, income: d.income - base.income, crackShare: d.crackShare - base.crackShare };
}

// ---------- progressive disclosure ----------
/** The first game, one novelty after another. Each waits for the previous one to have served. */
interface Gate {
  keys: string[];
  time: number;
  earned?: (s: GameState) => number;
  ready: (s: GameState) => boolean;
}
const owns =
  (id: RoomId, level = 1) =>
  (s: GameState) =>
    s.run.levels[id] >= level;
const GUICHET2_LEVEL = 5;
const GATES: Gate[] = [
  { keys: ['room.guichet', 'equation'], time: 55, ready: (s) => s.run.agents > 0 },
  { keys: ['guichet2'], time: 0, ready: owns('guichet', GUICHET2_LEVEL) },
  { keys: ['projects'], time: PROJECTS.double.seconds, earned: () => PROJECTS.double.cost, ready: () => true },
  { keys: ['room.photocopieuse'], time: 235, ready: (s) => s.run.projects.length > 0 },
  { keys: ['patience'], time: 345, ready: owns('photocopieuse') },
  { keys: ['room.attente'], time: 0, ready: (s) => s.stats.cracks > 0 },
  { keys: ['room.identite'], time: 520, ready: owns('attente') },
  { keys: ['inspector'], time: 660, ready: owns('identite') },
  { keys: ['room.cafe'], time: 720, ready: () => true },
  { keys: ['room.a38'], time: 870, ready: owns('cafe') },
  { keys: ['room.plante'], time: 1000, ready: owns('a38') },
  { keys: ['minutes'], time: 1080, ready: owns('plante') },
  { keys: ['room.archives'], time: 1170, ready: () => true },
  { keys: ['reform'], time: 0, earned: (s) => 0.8 * reformMin(s), ready: owns('archives') },
];
export interface Upcoming {
  key: string;
  /** Progress towards it, from 0 to 1. */
  part: number;
  /** Seconds left at the present pace, when only patience is needed. */
  wait?: number;
  /** Levels of the counter still wanted. */
  level?: [have: number, want: number];
}
/** What the player is working towards. Nothing while a purchase already on offer is what unlocks it. */
export function nextUp(s: GameState, income: number): Upcoming | null {
  if (!s.run.agents) return null;
  const left = (part: number, wait: number) => ({ part: Math.max(0, Math.min(1, part)), wait: Number.isFinite(wait) ? Math.max(0, wait) : undefined });
  const gate = GATES.find((g) => !s.seen.includes(g.keys[0]));
  if (gate) {
    const key = gate.keys[0], have = s.run.levels.guichet, now = s.stats.playSeconds, min = gate.earned?.(s) ?? 0;
    if (key === 'guichet2') return { key, part: have / GUICHET2_LEVEL, level: [have, GUICHET2_LEVEL] };
    if (gate.ready(s) && key !== 'room.attente') return { key, ...left(Math.min(gate.time ? now / gate.time : 1, min ? s.run.earned / min : 1), Math.max(gate.time - now, min > s.run.earned ? (min - s.run.earned) / income : 0)) };
  }
  for (const id of ROOM_IDS) {
    if (ROOMS[id].chapter === 0 || !(s.universe > 1 || s.chapter >= ROOMS[id].chapter)) continue;
    if (s.seen.includes('room.' + id)) {
      // Not opened yet: the following one waits for it.
      if (!s.run.levels[id]) break;
      continue;
    }
    const min = 0.5 * serviceCost(s, id);
    return { key: 'room.' + id, ...left(s.run.earned / min, (min - s.run.earned) / income) };
  }
  if (!s.seen.includes('reform') || canReform(s)) return null;
  const min = reformMin(s);
  return { key: 'reform.now', ...left(s.run.earned / min, (min - s.run.earned) / income) };
}
export function reveal(s: GameState): string[] {
  const { seen, run: r, stats } = s;
  const next = (...keys: string[]) => {
    const fresh = keys.filter((k) => !seen.includes(k));
    seen.push(...fresh);
    return fresh;
  };
  if (!seen.includes('agents')) return r.money >= 20 ? next('agents') : [];
  const gate = GATES.find((g) => !seen.includes(g.keys[0]));
  if (gate) return gate.ready(s) && stats.playSeconds >= gate.time && r.earned >= (gate.earned?.(s) ?? 0) ? next(...gate.keys) : [];
  if (stats.reforms >= 1 && !seen.includes('daily')) return next('daily');
  if (stats.reforms >= 2 && !seen.includes('pen')) return next('pen');
  if (stats.reforms >= 3 && !seen.includes('decrees')) return next('decrees');
  for (const id of ROOM_IDS) {
    if (ROOMS[id].chapter === 0 || !(s.universe > 1 || s.chapter >= ROOMS[id].chapter)) continue;
    if (!seen.includes('room.' + id)) return r.earned >= 0.5 * serviceCost(s, id) ? next('room.' + id) : [];
    if (!r.levels[id]) return [];
  }
  return [];
}
