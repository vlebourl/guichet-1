/** Simulated play with one visible card at a time. No future catalogue,
 * route edits or income forecasts. TRACE=1 logs the first hour minute by minute.
 * AUDIT=1 compares a manual drawing on a disposable copy at each reset.
 * UNIVERSES=1 stops at the first Big Bang. The long profiles take their
 * time over decisions after one hour and inspect the unfolded service list. */
import * as E from '../src/core/engine';
import { CONSTANT_IDS, CONSTANTS } from '../src/core/content';
import { checkAchievements } from '../src/core/achievements';
import type { GameState, ConstantId, RoomId } from '../src/core/types';

const profiles = { actif: [3, 2400], occasionnel: [4, 360], absent: [2, 180], decouverte: [1, 3600] };
const trace = !!process.env.TRACE;
const time = (x: number) => Math.floor(x / 60) + ':' + String(Math.floor(x % 60)).padStart(2, '0');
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

// Audit on a separate copy. The discovery player never receives this information.
// Measure a careful rearrangement as well as a more aggressive repeat strategy.
function drawingAudit(s: GameState) {
  const copy = structuredClone(s);
  const base = E.derive(copy).income;
  if (!base || !E.setManual(copy, true)) return;
  const rng = { seed: 123 };
  const pick = (n: number) => Math.floor(E.rand(rng) * n);
  let high = base;
  const values: number[] = [];
  for (const repeat of [false, true]) {
    for (let i = 0; i < 200; i++) {
      const route = copy.run.route;
      const next = [...route],
        a = pick(next.length),
        b = pick(next.length);
      if (repeat && i % 3 === 0) next.splice(a, 0, next[b]);
      else if (i % 5 === 0) next.splice(a, 1);
      else next.splice(a, 0, ...next.splice(b, 1));
      E.setRoute(copy, next);
      const d = E.derive(copy);
      if (d.income > high) high = d.income;
      else copy.run.route = route;
    }
    values.push(100 * (high / base - 1));
  }
  console.log('stylo', s.chapter + 1, s.run.route.length, ...values.map((x) => x.toFixed(1) + '%'));
}
function play(name: keyof typeof profiles, seed: number) {
  const firstHour = name === 'decouverte';
  const [visits, session] = profiles[name],
    day = 86400;
  const s = E.newGame(seed),
    rng = { seed },
    random = () => E.rand(rng);
  const pick = <T>(a: T[]) => a[Math.floor(random() * a.length)];
  let wall = 0,
    active = 0,
    firstReform = 0,
    inspector = 0,
    wait = 0,
    maxWait = 0,
    opening = 0,
    lastReform = 0;
  let high = 0,
    length = 0,
    cracks = 0,
    away = 0,
    total = 0,
    bang = 0,
    nextLook = 0;
  const services = new Set<RoomId>();
  const plays = firstHour ? 1 : Number(process.env.UNIVERSES ?? (name === 'actif' ? 6 : 1));
  const events: string[] = [],
    marked = new Set<string>();
  const note = (id: string) => {
    if (!marked.has(id)) {
      marked.add(id);
      events.push(time(active) + ' ' + id);
    }
  };
  const traceRow = (why: string) => {
    const d = E.derive(s);
    console.log(
      time(active),
      why,
      'run',
      s.run.earned.toPrecision(3),
      '€/s',
      d.income.toPrecision(3),
      'min/s',
      d.minutesPerSec.toPrecision(3),
      'n',
      s.run.route.length,
      'agents',
      s.run.agents,
      'guichet',
      s.run.levels.guichet,
      'cracks',
      d.crackShare.toFixed(2),
      'progress',
      (s.chapterMinutes / E.goalOf(s)).toPrecision(3)
    );
  };
  function reset() {
    const promote = E.canPromote(s);
    const meaningful = E.cerfaGain(s) >= Math.max(1, 0.3 * s.cerfaTotal);
    if (
      !promote &&
      (!s.seen.includes('reform') ||
        !E.canReform(s) ||
        (s.stats.reforms >= 3 && (!meaningful || active - lastReform < 2400)))
    )
      return;
    if (!firstReform) firstReform = active;
    const ch = s.chapter;
    const offer = E.rollOffer(s);
    if (process.env.AUDIT) drawingAudit(s);
    const result = E.reform(s, offer.length ? pick(offer) : null, promote);
    if (!result) throw new Error('invalid reform');
    lastReform = active;
    note(result + ' ' + s.stats.reforms);
    while (true) {
      const ids = E.visibleLaws(s).filter((k) => E.lawCost(s, k) <= s.cerfa);
      if (!ids.length) break;
      const id = pick(ids);
      if (!E.buyLaw(s, id)) break;
      note('loi.' + id);
    }
    if (!promote) return;
    if (s.universe === 1 || !bang || trace)
      console.log(
        'fin',
        ch + 1,
        (wall / day).toFixed(3) + 'j',
        time(active),
        s.stats.reforms,
        maxWait + 's',
        length,
        (100 * cracks).toFixed(1) + '%'
      );
    maxWait = high = wait = 0;
    if (result === 'bigbang') {
      console.log(
        'Univers',
        s.universe - 1,
        ((wall - bang) / day).toFixed(2) + 'j',
        services.size,
        'services',
        ((100 * away) / (s.stats.minutes - total)).toFixed(1) + '% hors ligne'
      );
      bang = wall;
      away = 0;
      total = s.stats.minutes;
      services.clear();
      invest(s);
    }
  }
  type Option = { cost: number; fresh: boolean; buy: () => boolean };
  function shop() {
    const r = s.run;
    const list: Option[] = [];
    const offer = (o: Option) => {
      if (o.cost <= r.money) list.push(o);
    };
    if (s.seen.includes('agents'))
      offer({
        cost: E.agentCost(s),
        fresh: !r.agents,
        buy: () => {
          const n = s.stats.reforms && r.agents && random() < 0.45 && E.agentCost(s, 10) <= r.money ? 10 : 1;
          const ok = E.buyAgent(s, n);
          if (ok) note('embauche');
          return ok;
        },
      });
    for (const id of E.visibleServices(s)) {
      offer({
        cost: E.serviceCost(s, id),
        fresh: !r.levels[id] || (id === 'guichet' && r.levels[id] === 1),
        buy: () => {
          const n = s.stats.reforms && r.levels[id] && random() < 0.45 && E.serviceCost(s, id, 10) <= r.money ? 10 : 1;
          const ok = E.buyService(s, id, n);
          if (ok) note('+' + id);
          return ok;
        },
      });
    }
    for (const id of E.visibleProjects(s)) {
      note('projet.' + id);
      offer({
        cost: E.projectCost(s, id),
        fresh: true,
        buy: () => {
          const ok = E.buyProject(s, id);
          if (ok) note('+' + id);
          return ok;
        },
      });
    }
    list.sort((a, b) => a.cost - b.cost);
    return list;
  }
  if (!firstHour)
    console.log(name, seed, '· fin chapitre | jours | actif min:s | réformes cumulées | attente max | longueur | abandons');
  for (let visit = 0; visit < (firstHour ? 1 : visits * 180) && s.universe <= plays; visit++) {
    if (visit) {
      s.lastSeen = wall * 1000;
      wall += day / visits - session;
      away += E.applyOffline(s, wall * 1000)?.minutes ?? 0;
    }
    for (let left = session; left > 0 && s.universe <= plays;) {
      const dt = Math.min(left, active < 3600 ? 1 : 6);
      for (const key of E.reveal(s)) note(key);
      const attentive = active >= nextLook && random() < 0.7;
      if (active >= nextLook) nextLook = active + (s.run.agents ? 3 : 1);
      if (attentive) reset();
      if (s.universe > plays) break;
      if (s.laws.adjoint) for (let k = 0; k < dt && E.adjointStep(s); k++) {}
      const options = shop();
      if (options.length) wait = 0;
      else if (s.seen.includes('agents')) {
        wait += dt;
        if (active < 600) opening = Math.max(opening, wait);
        maxWait = Math.max(maxWait, wait);
      }
      if (attentive) {
        const fresh = options.filter((o) => o.fresh);
        if (options.length) {
          const selected = pick(fresh.length && random() < 0.8 ? fresh : options.slice(0, 3));
          if (!selected.buy()) throw new Error('unbuyable offered card');
        }
      }
      const d = E.derive(s);
      if (attentive) {
        const taps = s.run.agents ? (random() < 0.5 ? 2 : 0) : 2;
        for (let i = 0; i < taps; i++) E.tapStamp(s, d);
      }
      if (s.seen.includes('inspector') && active >= inspector) {
        if (random() < 0.5) E.catchInspector(s, d);
        inspector = active + 100 + Math.floor(random() * 60);
      }
      if (d.minutesPerSec > high) {
        high = d.minutesPerSec;
        length = s.run.route.length;
        cracks = d.crackShare;
        for (const t of s.run.route) {
          services.add(s.run.grid[t]!.room);
          if (E.neighbours(t, s.run.rows, s.run.cols).some((i) => s.run.grid[i]?.room === 'plante')) services.add('plante');
        }
      }
      if (trace && (active < 3600 ? active % 60 === 0 : left <= dt)) traceRow('→');
      E.advance(s, d, dt);
      checkAchievements(s, d);
      active += dt;
      wall += dt;
      left -= dt;
    }
  }
  console.log(
    name,
    seed,
    'réforme',
    time(firstReform),
    'attente initiale',
    opening + 's',
    'chapitre',
    s.chapter + 1,
    (wall / day).toFixed(2) + 'j'
  );
  if (firstHour || trace) console.log(events.join(' · '));
  if (!firstHour && s.universe <= plays) traceRow('inachevé');
}
for (const name of Object.keys(profiles) as (keyof typeof profiles)[]) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  for (const seed of process.argv[3] ? [Number(process.argv[3])] : name === 'decouverte' ? [1, 2, 3, 4, 5] : [42])
    play(name, seed);
}
