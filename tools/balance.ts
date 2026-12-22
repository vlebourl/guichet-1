/** Deterministic playtest. Optional arguments: profile name, then RNG seed.
 * TRACE=1 prints each visit. UNIVERSES=2 BUILD=cash compares a money-first allocation.
 * All money, play time and resets go through the public engine. The player gets
 * perfect previews, makes batched purchases and knows which services will unlock.
 * A purchase counts when income or wasted time improves after the batch and edits.
 * The reported route is the record minutes/s for the chapter, not a proven optimum. */
import * as E from '../src/core/engine';
import { CONSTANT_IDS, CONSTANTS, LAWS, LAW_IDS, ROOM_IDS, ROOMS, UPGRADES, UPGRADE_IDS } from '../src/core/content';
import { checkAchievements } from '../src/core/achievements';
import type { ConstantId, DecreeId, Derived, GameState, LawId, RoomId } from '../src/core/types';

const profiles = { actif: [3, 2400], occasionnel: [4, 360], absent: [2, 180] };
const day = 86400;
const trace = !!process.env.TRACE;
const fmt = (n: number) => n.toPrecision(3);
const time = (s: number) => (s < 120 ? Math.round(s) + 's' : (s / 60).toFixed(1) + 'm');
const priority: Partial<Record<LawId, number>> = {
  budget: 4,
  inertie: 3,
  plan: 1,
  fileunique: 2,
  article: 9,
  adjoint: 12,
  botanique: 1,
  quatrieme: 15,
  jurisprudence: 4,
  mobilier: 3,
  dejavu: 3,
  zele: 1,
  heuressup: 2,
};
const preference: DecreeId[] = [
  'pontdemai',
  'horaires',
  'zeropapier',
  'rectoverso',
  'journeeportes',
  'moquette',
  'audit',
  'cafegratuit',
  'signature',
  'canicule',
  'numerisation',
  'greve',
];
function vote(s: GameState) {
  while (true) {
    const score = (k: LawId) => (priority[k] ?? 0.3) / E.lawCost(s, k);
    const law = LAW_IDS.filter(
      (k) => s.chapter >= LAWS[k].chapter && s.laws[k] < LAWS[k].max && E.lawCost(s, k) <= s.cerfa
    ).sort((a, b) => score(b) - score(a))[0];
    if (!law || !E.buyLaw(s, law)) break;
  }
}

function invest(s: GameState) {
  const values: Record<ConstantId, number> = {
    planck: 2,
    lumiere: 5,
    entropie: 8,
    hasard: 15,
    gravitation: 1,
    raccourci: 6,
    inflation: 2,
    vide: 4,
  };
  if (process.env.BUILD === 'cash') {
    values.planck = 8;
    values.entropie = 3;
  }
  for (;;) {
    const score = (k: ConstantId) => values[k] / E.constantCost(s, k);
    const id = CONSTANT_IDS.filter((k) => s.constants[k] < CONSTANTS[k].max && E.constantCost(s, k) <= s.quanta).sort(
      (a, b) => score(b) - score(a)
    )[0];
    if (!id || !E.buyConstant(s, id)) return;
  }
}

// Improve one legal drawing by insertions, deletions, reversals, room swaps and moves.
// Early money is worth more because it buys access to the rest of the catalogue.
function improve(s: GameState, random: () => number, attempts: number) {
  const r = s.run;
  const rooms = () => r.grid.flatMap((t, i) => (t && !ROOMS[t.room].passive ? [i] : []));
  const pick = (n: number) => Math.floor(random() * n);
  const utility = (d: Derived) => Math.log1p(d.income) * (r.earned < 1e5 ? 1 : 0.28) + Math.log1p(d.minutesPerSec);
  let best = E.derive(s);
  let choices = rooms();
  if (!choices.length) return best;
  for (let k = 0; k < attempts; k++) {
    const route = r.route.slice(),
      i = pick(route.length),
      j = pick(route.length),
      op = pick(10);
    const t = choices[pick(choices.length)];
    let undo: () => void;
    if (op < 2 && route.length) {
      const from = pick(r.grid.length),
        to = pick(r.grid.length);
      if (!E.moveRoom(s, from, to)) continue;
      undo = () => E.moveRoom(s, to, from);
    } else {
      const old = r.route;
      if (!route.length || (op <= 4 && route.length < best.maxRoute)) route.splice(pick(route.length + 1), 0, t);
      else if (op <= 5) route[i] = t;
      else if (op === 6) route.splice(i, 1);
      else if (op === 7) route.splice(j, 0, ...route.splice(i, 1));
      else [route[i], route[j]] = [route[j], route[i]];
      r.route = E.cleanRoute(s, route);
      undo = () => {
        r.route = old;
      };
    }
    const candidate = E.derive(s);
    if (utility(candidate) > utility(best)) {
      best = candidate;
      choices = rooms();
    } else undo();
  }
  E.setRoute(s, r.route);
  return best;
}

function shop(s: GameState, limit: number) {
  const r = s.run;
  let d = E.derive(s);
  let changed = false,
    actions = 0;
  for (; actions < limit; actions++) {
    let affectsFlow = false;
    let best = Infinity,
      buy: (() => boolean) | undefined;
    function propose(cost: number, weight: number, action: () => boolean) {
      if (cost <= r.money && cost / weight < best) {
        best = cost / weight;
        buy = action;
      }
    }
    const free = r.grid.map((_, i) => i).filter((i) => E.isFree(s, i));
    const missing = ROOM_IDS.filter((k) => E.roomUnlocked(s, k) && !E.countRoom(s, k)).length;
    for (const id of ROOM_IDS) {
      if (!E.roomUnlocked(s, id)) continue;
      const n = E.countRoom(s, id);
      const useful = r.route.filter((t) => r.grid[t]?.room === id).length;
      if (free.length && (n === 0 || (n < 4 && (useful || id === 'plante') && free.length > missing))) {
        const tile = free[0];
        propose(E.roomCost(s, id), n ? 0.6 : 5, () => {
          changed = true;
          return E.buyRoom(s, id, tile);
        });
      }
      if (useful && ROOMS[id].fee && d.main.steps.some((x) => x.room === id && x.pay)) {
        propose(E.levelCost(s, id), (useful * 3) / Math.max(1, r.levels[id]), () => E.buyLevel(s, id));
      }
    }
    for (const id of UPGRADE_IDS) {
      if (UPGRADES[id].chapter > s.chapter || r.upgrades[id] >= UPGRADES[id].max) continue;
      if (
        (id === 'cadence' && d.bottleneck < 0) ||
        (id === 'affluence' && d.bottleneck >= 0) ||
        (id === 'caisse' && !d.crackShare)
      )
        continue;
      propose(E.upgradeCost(s, id), id === 'couloir' || id === 'caisse' ? 0.6 : 5, () => {
        if (id === 'reglement' || id === 'patience') changed = true;
        affectsFlow = id === 'affluence' || id === 'cadence' || id === 'patience';
        return E.buyUpgrade(s, id);
      });
    }
    if (!buy || !buy()) break;
    if (affectsFlow) d = E.derive(s);
  }
  return { changed, actions };
}

function play(name: keyof typeof profiles, seed: number) {
  const [visits, session] = profiles[name],
    gap = day / visits - session;
  const universes = Number(process.env.UNIVERSES ?? (name === 'actif' ? 6 : 1));
  let bang = 0;
  let now = 0,
    lastPurchase = 0,
    maxWait = 0,
    openingWait = 0,
    firstBuy = 0,
    firstReform = 0;
  const s = E.newGame(seed),
    rng = { seed };
  const random = () => E.rand(rng);
  let nextInspect = 90,
    nextEdit = 0,
    resetAt = 0,
    visitsInChapter = 0;
  const used = new Set<RoomId>();
  let offlineMinutes = 0,
    progress = 0;
  let high = 0,
    route = '',
    cracks = 0,
    length = 0;
  console.log('\n' + name + ' • ' + visits + ' × ' + time(session) + ' par jour, graine ' + seed);
  console.log(
    'fin chap. | jours écoulés | actif cumulé | réformes cumulées (promotions incluses) | attente active max | meilleur trajet (longueur, pertes, services)'
  );
  const clock = () => (now / day).toFixed(3) + 'j ' + time(s.stats.playSeconds);
  for (let visit = 0; visit < 150 * visits; visit++) {
    visitsInChapter++;
    if (visit) {
      s.lastSeen = now * 1000;
      now += gap;
      offlineMinutes += E.applyOffline(s, now * 1000)?.minutes ?? 0;
    }
    let remaining = session;
    while (remaining > 0) {
      const active = s.stats.playSeconds;
      const promote = E.canPromote(s);
      // Reset for a meaningful law purchase when growth has slowed, unless close to promotion.
      const reset =
        E.canReform(s) &&
        E.cerfaGain(s) >= Math.max(1, s.cerfaTotal * 0.25) &&
        active - resetAt >= (s.stats.reforms ? 2700 : 1500) &&
        s.chapterMinutes < E.goalOf(s) * 0.8;
      if (promote || reset) {
        const offer = E.rollOffer(s);
        const decree = preference.filter((x) => offer.includes(x)).slice(0, 1 + s.constants.hasard);
        const ch = s.chapter;
        if (!firstReform) firstReform = active;
        if (trace) console.log('réforme', clock(), fmt(s.run.earned), E.cerfaGain(s), decree);
        const result = E.reform(s, decree, promote);
        vote(s);
        resetAt = active;
        if (promote) {
          if (s.universe <= 1 || trace || bang === 0)
            console.log(
              ch + 1,
              clock(),
              s.stats.reforms,
              time(maxWait),
              length,
              (100 * cracks).toFixed(1) + '%',
              route,
              '• ' + visitsInChapter + ' visites'
            );
          maxWait = high = 0;
          visitsInChapter = 1;
          if (result === 'bigbang') {
            console.log(
              'Univers',
              s.universe - 1,
              'durée',
              ((now - bang) / day).toFixed(2),
              'j • quanta cumulés',
              s.quantaTotal
            );
            console.log(
              'part hors ligne',
              ((100 * offlineMinutes) / (s.stats.minutes - progress)).toFixed(1) + '%',
              'services utilisés',
              used.size,
              'absents',
              ROOM_IDS.filter((k) => !used.has(k)).join(',') || 'aucun'
            );
            used.clear();
            offlineMinutes = 0;
            progress = s.stats.minutes;
            bang = now;
            if (s.universe > universes) break;
            invest(s);
            if (trace) console.log(JSON.stringify(s.constants));
          }
        }
      }
      const dt = Math.min(remaining, active < 600 ? 2 : 15);
      const before = E.derive(s);
      let bought = E.applyBlueprint(s);
      if (s.laws.adjoint) for (let i = 0; i < dt && E.adjointStep(s); i++) bought++;
      const { actions, changed } = shop(s, Math.ceil(dt / 2));
      const edit = changed || !s.run.route.length || active >= nextEdit || (actions + bought > 0 && active < 600);
      const d = edit ? improve(s, random, active < 600 ? 20 : 32) : E.derive(s);
      if (actions + bought && (d.income > before.income || d.minutesPerSec > before.minutesPerSec)) {
        if (active && !firstBuy) firstBuy = active;
        lastPurchase = active;
      }
      if (edit) nextEdit = active + 90;
      if (d.minutesPerSec > high) {
        high = d.minutesPerSec;
        length = s.run.route.length;
        cracks = d.crackShare;
        route = s.run.route.map((t) => s.run.grid[t]!.room).join(' ');
        for (const t of s.run.route) {
          used.add(s.run.grid[t]!.room);
          if (E.neighbours(t, d.ctx.rows).some((i) => s.run.grid[i]?.room === 'plante')) used.add('plante');
        }
      }
      if (active >= nextInspect) {
        if (random() < 0.65) E.catchInspector(s, d);
        nextInspect = active + 100 + random() * 60;
      }
      // A few bursts of stamping per visit; don't assume continuous tapping.
      for (let i = 0; i < dt; i++) {
        if ((active + i) % 120 < 25) for (let j = 0; j < 2; j++) E.tapStamp(s, d);
        E.advance(s, d, 1);
      }
      checkAchievements(s, d);
      now += dt;
      remaining -= dt;
      const wait = active + dt - lastPurchase;
      if (active < 600) openingWait = Math.max(openingWait, wait);
      maxWait = Math.max(maxWait, wait);
      if (trace && (!remaining || (active + dt) % 600 === 0))
        console.log(
          clock(),
          s.chapter + 1,
          'earned',
          fmt(s.run.earned),
          '€/s',
          fmt(d.income),
          'min/s',
          fmt(d.minutesPerSec),
          'progress',
          fmt(s.chapterMinutes / E.goalOf(s)),
          'pat',
          d.patience,
          'flow',
          fmt(d.flow),
          'cracks',
          fmt(d.crackShare),
          'n',
          s.run.route.length,
          'decree',
          s.run.decrees.join()
        );
    }
    if (s.universe > universes) break;
  }
  console.log('Achat suivant', time(firstBuy), 'attente max (10 min)', time(openingWait), '1re réforme', time(firstReform));
  if (s.universe <= universes) console.log('Inachevé après 150 jours', s.chapter + 1, fmt(s.chapterMinutes / E.goalOf(s)));
}
for (const name of Object.keys(profiles) as (keyof typeof profiles)[]) {
  if (!process.argv[2] || name === process.argv[2]) play(name, Number(process.argv[3] ?? 42));
}
