import type { DailyPuzzle, DailyScore } from '../contracts';
import { rand, simulateRoute, walk } from '../core/engine';
import { ROOM_IDS, ROOMS } from '../core/content';
import type { DailyRecord, RoomId, RouteContext, RuleId } from '../core/types';

const epoch = Date.UTC(2026, 11, 22);
// Only rules affecting walking, annoyance or minutes belong in the daily rotation.
const rotation: RuleId[] = ['norme', 'vide', 'boucle', 'escaliers'];
const pool: RoomId[] = ['derogation', 'archives', 'cafe', 'attente', 'ferme', 'photocopieuse', 'commission', 'tube'];

export function puzzleFor(date: Date): DailyPuzzle {
  const local = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const number = 1 + (local - epoch) / 86400000;
  const rng = { seed: local / 86400000 };
  const pick = (n: number) => Math.floor(rand(rng) * n);
  const rule = rotation[(((number - 1) % rotation.length) + rotation.length) % rotation.length];
  // Fixed visitor and office conditions, independent of all campaign progression.
  const ctx: RouteContext = {
    rule,
    cols: 5,
    rows: 5,
    blocked: [],
    grid: Array(25).fill(null),
    levels: Object.fromEntries(ROOM_IDS.map((id) => [id, 1])) as RouteContext['levels'],
    corridorFee: 0,
    walkCost: 1,
    annoyMul: 1,
    dejaVu: 0.5,
    plant: 0.25,
    photoMul: 1,
    feeMul: 1,
    timeMul: 1,
    crackKeep: 0,
    cafeBoost: 1,
  };
  const tiles = ctx.grid.map((_, i) => i);
  const rooms: RoomId[] = ['photocopieuse', 'ferme', 'attente', 'tube', 'cafe', 'archives', 'commission', 'guichet'];
  // Vary the useful combinations, not just the drawing. Some days must
  // be solved without a commission, a café or a closed counter.
  const omit = (['commission', 'cafe', 'ferme', null, null] as const)[pick(5)];
  if (omit) rooms[rooms.indexOf(omit)] = omit === 'cafe' ? 'attente' : 'archives';
  const extras = pool.filter((id) => id !== omit);
  const count = 9 + pick(5);
  while (rooms.length < count) rooms.push(...extras.splice(pick(extras.length), 1));
  const patience = 40 + pick(8) + (rule === 'escaliers' || rule === 'vide' ? 8 : 0);
  const p = { date: new Date(local).toISOString().slice(0, 10), number, ctx, patience, maxRoute: 8 + pick(3) };
  // Reject boards where even an early exit from a row-major walk is competitive.
  for (let attempt = 0; ; attempt++) {
    const free = [...tiles];
    ctx.grid.fill(null);
    for (const room of rooms) ctx.grid[free.splice(pick(free.length), 1)[0]] = { room };
    const simple = tiles.filter((i) => ctx.grid[i]).slice(0, p.maxRoute);
    const naive = Math.max(...simple.map((_, i) => scoreDaily(p, simple.slice(0, i + 1)).minutes));
    const witness = searchDaily(p, 3);
    if (witness.minutes > 2 * naive && witness.route.length >= 6) return p;
    // A guaranteed witness with the same rule and patience. All high
    // value services are near the exit, behind the naïve drawing's limit.
    if (attempt === 15) {
      ctx.grid.fill(null);
      const fallback: RoomId[] = [
        'identite',
        'guichet',
        'identite',
        'guichet',
        'identite',
        'tube',
        'photocopieuse',
        'attente',
        'tube',
        'cafe',
        'ferme',
        'commission',
        'archives',
      ];
      fallback.forEach((room, i) => {
        ctx.grid[25 - fallback.length + i] = { room };
      });
      return p;
    }
  }
}

export function scoreDaily(p: DailyPuzzle, route: number[]): DailyScore {
  if (
    !route.length ||
    route.length > p.maxRoute ||
    route.some(
      (t, i) =>
        !Number.isInteger(t) ||
        !p.ctx.grid[t] ||
        p.ctx.blocked.includes(t) ||
        ROOMS[p.ctx.grid[t]!.room].passive ||
        route[i - 1] === t
    )
  )
    return { survived: false, minutes: 0, stamps: 0 };
  const r = simulateRoute(p.ctx, route, p.patience);
  return { survived: r.crackAt < 0, minutes: r.crackAt < 0 ? Math.floor(r.minutes) : 0, stamps: r.steps.length };
}

interface Candidate {
  route: number[];
  potential: number;
}

/** A prefix can fail on the walk out and still be saved by a café or a tube.
 * Reserve some patience for the remaining stamps; estimate how much of the
 * biggest time sinks remains after duplicate penalties. Simulate all fees and
 * actual scores in the campaign engine, including the final walk. */
export function searchDaily(p: DailyPuzzle, width: number) {
  const tiles = p.ctx.grid.flatMap((t, i) => (t && !ROOMS[t.room].passive && !p.ctx.blocked.includes(i) ? [i] : []));
  const sinks = tiles.filter((i) => ROOMS[p.ctx.grid[i]!.room].minutes >= 240);
  let beam: Candidate[] = [{ route: [], potential: 0 }];
  let best = { route: [] as number[], minutes: 0 };
  for (let depth = 1; depth <= p.maxRoute; depth++) {
    const next: Candidate[] = [];
    for (const prefix of beam)
      for (const t of tiles) {
        if (prefix.route.at(-1) === t) continue;
        const route = [...prefix.route, t];
        const r = simulateRoute(p.ctx, route, p.patience);
        if (r.crackAt >= 0 && r.crackAt < depth) continue;
        if (r.crackAt < 0 && Math.floor(r.minutes) > best.minutes) best = { route, minutes: Math.floor(r.minutes) };
        if (depth === p.maxRoute) continue;
        const step = r.steps[depth - 1];
        let future = 0;
        for (const tile of sinks) {
          let n = 0;
          for (let i = depth - 1; i >= 0; i--) {
            if (route[i] === tile) n++;
            if (p.ctx.grid[route[i]]!.room === 'derogation') break;
          }
          const w = walk(t, tile, p.ctx);
          const distance = step.room === 'tube' ? 0 : w.h + w.v * (p.ctx.rule === 'escaliers' ? 2 : 1);
          future +=
            (1 - 0.02 * distance) *
            ROOMS[p.ctx.grid[tile]!.room].minutes *
            (p.ctx.rule === 'boucle' ? 1 + n * 0.25 : p.ctx.dejaVu ** n);
        }
        const budget = step.patience + (step.room === 'cafe' ? 8 : step.room === 'tube' ? 4 : 0);
        const left = Math.min(p.maxRoute - depth, budget / 7);
        const potential = step.minutes + Math.sqrt(step.thickness) * future * Math.min(1.6, left / 2.5);
        next.push({ route, potential });
      }
    // Avoid filling the beam with permutations of the same services.
    const distinct = new Set<number>();
    beam = [];
    for (const c of next.sort((a, b) => b.potential - a.potential)) {
      let mask = 0;
      for (const tile of c.route) mask |= 1 << tile;
      const key = mask * 32 + c.route[depth - 1];
      if (distinct.has(key)) continue;
      distinct.add(key);
      beam.push(c);
      if (beam.length === width) break;
    }
  }
  if (width > 3) {
    // Refine the winner where future patience estimates were too conservative.
    const tryPath = (route: number[]) => {
      const { minutes } = scoreDaily(p, route);
      if (minutes > best.minutes) best = { route, minutes };
    };
    for (let pass = 0; pass < 4; pass++) {
      const r = best.route;
      for (let i = 0; i <= r.length; i++) {
        for (const t of tiles) {
          if (i < r.length) tryPath([...r.slice(0, i), t, ...r.slice(i + 1)]);
          if (r.length < p.maxRoute) tryPath([...r.slice(0, i), t, ...r.slice(i)]);
        }
        for (let j = i + 1; j < r.length; j++) {
          const swap = [...r];
          [swap[i], swap[j]] = [swap[j], swap[i]];
          tryPath(swap);
        }
      }
      if (r === best.route) break;
    }
  }
  return best;
}

export function solveDaily(p: DailyPuzzle) {
  const best = searchDaily(p, 56);
  const witness = searchDaily(p, 3);
  return best.minutes >= witness.minutes ? best : witness;
}

export function medal(minutes: number, best: number): 0 | 1 | 2 | 3 | 4 {
  if (!(minutes > 0) || !(best > 0)) return 0;
  return minutes >= best ? 4 : minutes >= best * 0.85 ? 3 : minutes >= best * 0.6 ? 2 : 1;
}
export function shareText(p: DailyPuzzle, s: DailyScore, medal: number, lang: 'fr' | 'en'): string {
  const count = Math.min(4, Math.max(0, Math.floor(medal)));
  return (
    'Guichet 1 #' +
    p.number +
    ' · ' +
    s.minutes +
    (lang === 'fr' ? ' min perdues · ' : ' min lost · ') +
    '■'.repeat(count) +
    '□'.repeat(4 - count)
  );
}

/** Replay today's saved drawing after a rules update. A legitimate route may beat the beam. */
export function reconcileDaily(p: DailyPuzzle, records: DailyRecord[], minister?: number): boolean {
  const at = records.findIndex((r) => r.date === p.date);
  if (at < 0) return false;
  const old = records[at];
  const { minutes, survived } = scoreDaily(p, old.route);
  if (!survived) {
    records.splice(at, 1);
    return true;
  }
  const rank = minister === undefined ? (minutes === old.best ? old.medal : 0) : medal(minutes, minister);
  if (old.best === minutes && old.medal === rank) return false;
  records[at] = { ...old, best: minutes, medal: rank };
  return true;
}
