import { describe, expect, it } from 'vitest';
import * as E from '../src/core/engine';
import { AGE_OF_UNIVERSE_MIN, CHAPTERS, DECREES, ROOM_IDS, ROOMS } from '../src/core/content';
import type { RoomId } from '../src/core/types';

function game(chapter = 0) {
  const s = E.newGame(0);
  s.chapter = chapter;
  s.run = E.newRun(chapter, s.laws);
  return s;
}
function plan(...ids: RoomId[]) {
  const ctx = E.routeContext(game());
  ctx.cols = 5;
  ctx.rows = 4;
  ctx.grid = Array(20).fill(null);
  for (const id of ROOM_IDS) ctx.levels[id] = 1;
  ids.forEach((room, i) => (ctx.grid[i] = { room }));
  return ctx;
}
function opening() {
  const s = game();
  s.seen.push('agents', 'room.guichet');
  s.run.agents = 1;
  return s;
}

describe('first steps', () => {
  it('starts with one usable counter and no passive income', () => {
    const s = game(),
      d = E.derive(s);
    expect(s.run).toMatchObject({ cols: 1, rows: 1, money: 0, agents: 0, route: [0] });
    expect(E.reveal(s)).toEqual([]);
    expect(E.visibleServices(s)).toEqual([]);
    expect(E.visibleProjects(s)).toEqual([]);
    expect(d.income).toBe(0);
    E.advance(s, d, 60);
    expect(s.run.money).toBe(0);
    for (let i = 0; i < 24; i++) expect(E.tapStamp(s, d)).toBe(1);
    expect(s.stats.visitors).toBe(24);
    expect(s.stats.minutes).toBe(24 * d.minutesPerVisitor);
    expect(E.reveal(s)).toEqual(['agents']);
    expect(E.reveal(s)).toEqual([]);
    expect(E.buyAgent(s)).toBe(true);
    expect(E.reveal(s)).toEqual([]);
    s.stats.earned = 60;
    expect(E.reveal(s)).toEqual(['room.guichet', 'equation']);
    expect(E.derive(s).income).toBeCloseTo(0.6);
  });
  it('does not skip the punch line, the first project or the first crack even with unlimited money', () => {
    const s = opening();
    s.run.money = s.run.earned = s.stats.earned = 1e15;
    expect(E.reveal(s)).toEqual([]);
    expect(E.buyService(s, 'photocopieuse')).toBe(false);
    expect(E.buyService(s, 'guichet', 4)).toBe(true);
    expect(s.run.cols).toBe(2);
    expect(s.run.route).toEqual([0, 1]);
    expect(E.reveal(s)).toEqual(['guichet2']);
    expect(E.reveal(s)).toEqual(['projects']);
    expect(E.reveal(s)).toEqual([]);
    expect(E.buyProject(s, 'double')).toBe(true);
    expect(E.buyProject(s, 'double')).toBe(false);
    expect(E.tapStamp(s, E.derive(s))).toBeCloseTo(2 * E.derive(s).valuePerVisitor);
    expect(E.reveal(s)).toEqual(['room.photocopieuse']);
    expect(E.buyService(s, 'photocopieuse')).toBe(true);
    expect(E.derive(s).crackShare).toBe(0);
    expect(E.reveal(s)).toEqual(['patience']);
    expect(E.derive(s).crackShare).toBeGreaterThan(0);
    expect(E.reveal(s)).toEqual([]);
    E.advance(s, E.derive(s), 10);
    expect(E.reveal(s)).toEqual(['room.attente']);
    expect(E.visibleProjects(s).length).toBeLessThanOrEqual(3);
  });
  it('prices a batch exactly, charges once and rejects invalid quantities without side effects', () => {
    const s = opening();
    s.run.money = 1e10;
    const before = structuredClone(s);
    for (const n of [0, -1, NaN, Infinity, 1.2, E.MAX_LEVEL + 1]) {
      expect(E.buyAgent(s, n)).toBe(false);
      expect(E.buyService(s, 'guichet', n)).toBe(false);
    }
    const gain = E.gainOf(s, { kind: 'service', id: 'guichet', n: 24 });
    const old = E.derive(s);
    expect(s).toEqual(before);
    const cost = E.serviceCost(s, 'guichet', 24) + E.agentCost(s, 24);
    expect(E.buyService(s, 'guichet', 24)).toBe(true);
    const next = E.derive(s);
    expect(next.income - old.income).toBeCloseTo(gain.income);
    expect(next.valuePerVisitor - old.valuePerVisitor).toBeCloseTo(gain.valuePerVisitor);
    expect(E.buyAgent(s, 24)).toBe(true);
    for (let i = 0; i < 24; i++) {
      E.buyService(before, 'guichet');
      E.buyAgent(before);
    }
    expect(s.run.money).toBe(before.run.money);
    expect(1e10 - s.run.money).toBe(cost);
    expect([1, 9, 10, 24, 25, 49, 50, 100, 200].map(E.levelMul)).toEqual([1, 9, 20, 48, 100, 196, 400, 1600, 6400]);
  });
  it('keeps installed rooms still during growth, and preserves a manual drawing until returning to automatic', () => {
    const s = opening();
    s.run.money = 1e15;
    s.seen.push(...ROOM_IDS.map((k) => 'room.' + k));
    expect(E.setManual(s, true)).toBe(false);
    E.buyService(s, 'guichet', 4);
    E.buyService(s, 'photocopieuse');
    expect(s.run.cols).toBe(3);
    const first = s.run.grid.slice(0, 3);
    s.stats.reforms = 2;
    expect(E.setManual(s, true)).toBe(true);
    E.setRoute(s, [2, 0]);
    E.buyService(s, 'attente');
    expect(s.run.rows).toBe(2);
    expect(s.run.route).toEqual([2, 0]);
    expect(s.run.grid.slice(0, 3)).toEqual(first);
    expect(E.cell(-2, s.run.rows, s.run.cols)).toEqual([2, 2]);
    E.autoPlan(s);
    expect(s.run.manual).toBe(false);
    expect(s.run.route).toContain(5);
    const same = structuredClone(s);
    E.autoPlan(s);
    expect(s).toEqual(same);
  });
  it('fits all offices around the pillars even in later universes', () => {
    for (const chapter of CHAPTERS) {
      const s = game(chapter.id);
      s.universe = 2;
      for (const id of ROOM_IDS) s.run.levels[id] = 50;
      E.autoPlan(s);
      for (const id of ROOM_IDS) expect(E.countRoom(s, id)).toBe(id === 'plante' ? 4 : 2);
      for (const t of chapter.blocked) expect(s.run.grid[t]).toBeNull();
      expect(s.run.rows).toBeLessThanOrEqual(7);
    }
  });
  it('offers just one first law and no decree until the third reform', () => {
    const s = game();
    s.seen.push('reform');
    expect(E.visibleLaws(s)).toEqual([]);
    for (let i = 1; i <= 2; i++) {
      s.run.earned = E.REFORM_MIN;
      expect(E.rollOffer(s)).toEqual([]);
      expect(E.reform(s, null, false)).toBe('reform');
      expect(E.visibleLaws(s)).toHaveLength(3);
      if (i === 1) {
        expect(E.buyLaw(s, 'inertie')).toBe(true);
        expect(E.buyLaw(s, 'mobilier')).toBe(false);
        expect(E.visibleLaws(s)).toEqual([]);
      }
    }
    expect(E.rollOffer(s)).toHaveLength(3);
  });
});

describe('patience and rules', () => {
  it('a refused form cannot supply its own missing fourth stamp', () => {
    const ctx = plan('guichet', 'attente', 'identite', 'a38', 'photocopieuse');
    const r = E.simulateRoute(ctx, [0, 1, 2, 3, 0, 3, 4, 3], 150);
    expect(r.steps.filter((t) => t.room === 'a38').map((x) => x.pay > 0)).toEqual([false, false, true]);
  });
  it('cannot revive in a café after giving up on the way there', () => {
    expect(E.simulateRoute(plan('cafe'), [0], 1).crackAt).toBe(0);
    const r = E.simulateRoute(plan('guichet'), [0], 12);
    expect(r.crackAt).toBe(1);
    expect(r.value).toBe(0);
    expect(E.simulateRoute(plan('guichet'), [0], 13).value).toBeGreaterThan(0);
  });
  it('offers relief for the next stop only, and free walking even to the exit', () => {
    const r = E.simulateRoute(plan('cafe', 'ferme', 'ferme'), [0, 1, 2], 30);
    expect(r.steps[1].patience).toBe(29);
    expect(r.steps[2].patience).toBe(16);
    expect(E.simulateRoute(plan('tube'), [0], 3).patienceLeft).toBe(1);
  });
  it('foreign rules work together with chapter rules', () => {
    for (const ch of CHAPTERS) for (let u = 2; u < 20; u++) expect(E.extraRuleOf(u, ch.rule)).not.toBe(ch.rule);
    const ctx = plan('guichet', 'guichet', 'identite', 'temps', 'temps');
    ctx.rule = 'norme';
    ctx.extraRule = 'veto';
    const r = E.simulateRoute(ctx, [0, 1, 2, 3, 0], 100);
    expect(r.steps[1].pay).toBe(0);
    expect(r.steps[3].pay).toBe(0);
    expect(r.steps[4].note).toBe('afterveto');
    expect(E.simulateRoute(ctx, [3, 4], 100).steps[1].pay).toBe(0);
    ctx.extraRule = 'vide';
    expect(E.walk(0, 19, ctx)).toEqual({ h: 1, v: 1 });
    ctx.extraRule = 'escaliers';
    expect(E.simulateRoute(ctx, [0], 100).patienceLeft).toBe(83);
    ctx.extraRule = 'boucle';
    const b = E.simulateRoute(ctx, [0, 2, 0], 100);
    expect(b.steps[2].pay).toBeGreaterThan(b.steps[0].pay);
  });
  it('keeps agent throughput constant on return visits and salvages a deposit on cracks', () => {
    const s = opening();
    s.run.levels.guichet = 5;
    E.autoPlan(s);
    s.seen.push('patience');
    const flow = E.derive(s).flow;
    E.setRoute(s, [0, 1, 0, 1, 0, 1, 0, 1]);
    expect(E.derive(s).flow).toBe(flow);
    expect(s.run.route).toEqual([0, 1]);
    s.chapter = 6;
    E.setRoute(s, [0, 1, 0, 1, 0, 1]);
    expect(s.run.route).toEqual([0, 1, 0, 1]);
    s.run.levels.ferme = 50;
    E.autoPlan(s);
    E.setRoute(s, [0, 2, 1, 3, 2, 3]);
    expect(E.derive(s).main.value).toBe(0);
    s.laws.cautionnement = 1;
    expect(E.derive(s).main.value).toBeGreaterThan(0);
  });
});

describe('time and prestige', () => {
  it('caps absence once and ignores clock rollback', () => {
    const s = opening(),
      d = E.derive(s);

    const report = E.applyOffline(s, 86400000)!;
    expect(report.counted).toBe(E.offlineCapSeconds(s));
    expect(report.money).toBeCloseTo(d.income * report.counted * E.OFFLINE_RATE);
    expect(s.stats.playSeconds).toBe(0);

    for (const now of [0, 86400000, NaN, Infinity]) expect(E.applyOffline(s, now)).toBeNull();
    E.advance(s, d, 15);
    expect(s.stats.earned - report.money).toBeCloseTo(d.income * 15);
  });
  it('rejects invalid deltas and empty drawings', () => {
    const s = game();
    s.run.route = [];
    const d = E.derive(s);
    for (const dt of [-1, Infinity, NaN]) E.advance(s, d, dt);
    expect(E.tapStamp(s, d)).toBe(0);
    expect(E.catchInspector(s, d)).toBe(0);
    expect(s.stats).toEqual(game().stats);
  });
  it('requires offered, distinct decrees and preserves chapter progress through reform', () => {
    const s = game();
    s.seen.push('reform');
    s.stats.reforms = 2;
    s.chapterMinutes = 42;
    s.run.earned = E.REFORM_MIN;
    const offer = E.rollOffer(s).slice();
    expect(E.rollOffer(s)).toEqual(offer);
    expect(
      E.reform(
        s,
        DECREES.find((d) => !offer.includes(d))!,
        false
      )
    ).toBeNull();
    expect(E.reform(s, offer.slice(0, 2), false)).toBeNull();
    s.constants.hasard = 1;
    expect(E.reform(s, [offer[0], offer[0]], false)).toBeNull();
    expect(E.reform(s, offer.slice(0, 2), false)).toBe('reform');
    expect(s.chapterMinutes).toBe(42);
    expect(s.cerfa).toBe(3);
    expect(s.run.decrees).toEqual(offer.slice(0, 2));
    expect(E.reform(s, null, false)).toBeNull();
  });
  it('Big Bang clears the previous economy and keeps permanent progress', () => {
    const s = game(6);
    s.stats.reforms = 3;
    s.laws.budget = 2;
    s.cerfa = s.cerfaTotal = 30;
    s.achievements.push('premier');
    s.settings.lang = 'en';
    expect(E.goalOf(s)).toBe(AGE_OF_UNIVERSE_MIN);
    s.chapterMinutes = AGE_OF_UNIVERSE_MIN;
    const reward = E.quantaGain(s);
    expect(E.reform(s, E.rollOffer(s)[0], true)).toBe('bigbang');
    expect(s.quanta).toBe(reward);
    expect(s.universe).toBe(2);
    expect(s.run.decrees).toEqual([]);
    expect(s.cerfaTotal + s.cerfa + s.laws.budget).toBe(0);
    expect(s.settings.lang).toBe('en');
    expect(s.achievements).toContain('premier');
    expect(E.goalOf(s)).toBeGreaterThan(CHAPTERS[0].goal);
    expect(E.buyConstant(s, 'raccourci')).toBe(true);
    for (let i = 0; i < 500; i++) {
      for (let ch = s.chapter; ch < 7; ch++) {
        s.chapterMinutes = E.goalOf(s);
        E.reform(s, null, true);
      }
      E.buyConstant(s, 'entropie');
      expect(s.chapter).toBe(1);
      expect(Number.isFinite(E.routeContext(s).timeMul * E.goalOf(s))).toBe(true);
    }
    expect(s.universe).toBe(502);
    expect(ROOMS.guichet.cost).toBeLessThanOrEqual(s.run.money);
  });
});

describe('physical constants', () => {
  it('lets the same quanta buy a faster queue, a larger bill or a longer delay', () => {
    const s = opening();
    s.universe = 2;
    s.quanta = E.quantaGain(game(6));
    expect(E.goalOf(s)).toBe(CHAPTERS[0].goal * 10);
    const before = E.derive(s);
    expect(E.buyConstant(s, 'planck')).toBe(true);
    const after = E.derive(s);
    expect(after.income).toBeCloseTo(before.income * 2);
    expect(after.minutesPerSec).toBe(before.minutesPerSec);
    expect(E.buyConstant(s, 'lumiere')).toBe(true);
    expect(E.derive(s).flow).toBeCloseTo(before.flow * 2);
    expect(E.buyConstant(s, 'entropie')).toBe(true);
    expect(E.derive(s).minutesPerVisitor).toBeCloseTo(before.minutesPerVisitor * 2.5);
    expect(E.buyConstant(s, 'hasard')).toBe(false);
  });

  it('keeps new universes playable after hundreds of resets even without investing', () => {
    for (const universe of [2, 6, 51, 100, 501, 1000]) {
      const s = game(6);
      s.stats.reforms = 3;
      s.seen.push('agents');
      s.universe = universe - 1;
      s.chapterMinutes = E.goalOf(s);
      E.reform(s, null, true);
      expect(E.buyAgent(s)).toBe(true);
      E.setRoute(s, [0]);
      const d = E.derive(s);
      expect(Number.isFinite(d.income)).toBe(true);
      expect(E.goalOf(s) / d.minutesPerSec).toBeGreaterThan(0);
      expect(E.goalOf(s) / d.minutesPerSec).toBeLessThan((30 * CHAPTERS[0].goal) / E.derive(opening()).minutesPerSec);
      expect(E.serviceCost(s, 'guichet') / d.income).toBeLessThan(100);
      expect(E.quantaGain(s)).toBeGreaterThan(0);
    }
  });

  it('keeps the offered decrees stable if the presentation sorts or mutates a copy', () => {
    const s = game();
    s.stats.reforms = 2;
    const seen = E.rollOffer(s);
    const original = [...seen];
    seen.pop();
    expect(E.rollOffer(s)).toEqual(original);
  });
});

describe('constantes achetées juste après le Big Bang', () => {
  it('« raccourci » et « vide » agissent sur l’univers qui s’ouvre, pas sur une partie commencée', () => {
    const s = E.newGame(0);
    s.universe = 2;
    s.quanta = 1e6;
    s.run.money = 24;
    const money = s.run.money;
    expect(E.buyConstant(s, 'vide')).toBe(true);
    expect(s.run.money).toBeCloseTo(money * 10);
    expect(E.buyConstant(s, 'raccourci')).toBe(true);
    expect(s.chapter).toBe(1);
    expect(s.run.grid.filter(Boolean)).toHaveLength(1);
    s.run.earned = 5;
    expect(E.buyConstant(s, 'raccourci')).toBe(true);
    expect(s.chapter).toBe(1);
  });
});

describe('office effects', () => {
  it('halves fees and thickening on each additional office, while returns keep their own déjà-vu discount', () => {
    const ctx = plan('guichet', 'guichet', 'guichet');
    const { steps } = E.simulateRoute(ctx, [0, 1, 2, 0], 100);
    expect(steps[0].pay).toBe(1);
    expect(steps[1].pay).toBeCloseTo(1.1 / 2);
    expect(steps[2].pay).toBeCloseTo(1.15 / 4);
    expect(steps[3].pay).toBeCloseTo(1.175 * ctx.dejaVu);
  });
  it('applies the A38 and Archives percentage once, on top of the new base fees', () => {
    const ctx = plan('guichet', 'attente', 'photocopieuse', 'identite', 'a38', 'archives', 'a38');
    const { steps } = E.simulateRoute(ctx, [0, 1, 2, 3, 4, 5, 6], 150);
    const total = (n: number) => steps.slice(0, n).reduce((sum, x) => sum + x.pay, 0);
    expect(steps[4].pay).toBeCloseTo(18 * steps[3].thickness + 0.4 * total(4));
    expect(steps[5].pay).toBeCloseTo(6 * 5 * steps[4].thickness + 0.04 * 5 * total(5));
    expect(steps[6].pay).toBeCloseTo((18 * steps[5].thickness) / 2);
    const flowers = plan('guichet', 'plante');
    flowers.grid[5] = { room: 'plante' };
    expect(E.simulateRoute(flowers, [0], 100).value).toBeCloseTo(1.3);
  });
});

describe('manual drawing', () => {
  it('keeps the advantage over an automatic plan within forty percent, including in the loop', () => {
    const s = game(6);
    s.stats.reforms = 5;
    s.run.agents = 20;
    s.seen.push('patience');
    for (const id of ROOM_IDS) s.run.levels[id] = 80;
    s.laws.mobilier = 15;
    s.laws.article = 8;
    E.autoPlan(s);
    const auto = E.derive(s);
    const plan = [...s.run.route];
    const manual = structuredClone(s);
    E.setManual(manual, true);
    let profitable = false;
    for (let i = 0; i < plan.length; i++) {
      const route = [...plan.slice(i), ...plan.slice(0, i)];
      E.setRoute(manual, [...route, ...route, ...route]);
      expect(manual.run.route).toHaveLength(plan.length * 2);
      const d = E.derive(manual);
      if (d.income > 1.15 * auto.income) profitable = true;
      expect(d.income).toBeLessThanOrEqual(1.4 * auto.income);
      expect(d.minutesPerSec).toBeLessThanOrEqual(1.4 * auto.minutesPerSec);
      expect(d.outcomes.reduce((total, row) => total + row.value * row.share, 0)).toBeCloseTo(d.valuePerVisitor);
    }
    expect(profitable).toBe(true);
    E.autoPlan(manual);
    expect(E.derive(manual).income).toBe(auto.income);
  });
  it('does not compound the previous fee across two time offices', () => {
    const ctx = plan('guichet', 'temps', 'temps');
    const { steps } = E.simulateRoute(ctx, [0, 1, 2], 100);
    expect(steps[1].pay).toBeGreaterThan(steps[0].pay);
    expect(steps[2].pay).toBeCloseTo(steps[1].thickness / 2);
  });
});

it('la loi « budget » verse son crédit dès le vote', () => {
  const s = E.newGame(0);
  s.stats.reforms = 1; s.cerfa = 3;
  const before = s.run.money;
  expect(E.buyLaw(s, 'budget')).toBe(true);
  expect(s.run.money).toBe(before + 100);
});
