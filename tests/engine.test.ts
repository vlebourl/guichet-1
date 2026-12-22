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
  ids.forEach((room, i) => {
    ctx.grid[i] = { room };
  });
  return ctx;
}
function opening() {
  const s = game();
  E.buyRoom(s, 'guichet', 0);
  E.setRoute(s, [0]);
  return s;
}

describe('construction', () => {
  it('can afford another investment within 15 seconds even without tapping', () => {
    const s = opening();
    E.advance(s, E.derive(s), 14.9);
    expect(E.buyLevel(s, 'guichet')).toBe(true);
  });
  it('refunds the marginal price, regardless of sale order and swaps', () => {
    const s = game(6);
    s.run.money = 1e13;
    for (const id of ROOM_IDS) {
      for (let i = 0; i < 3; i++) expect(E.buyRoom(s, id, i)).toBe(true);
      E.moveRoom(s, 1, 6);
      for (const i of [0, 6, 2]) expect(E.sellRoom(s, i)).toBe(true);
      expect(E.sellRoom(s, 2)).toBe(false);
      expect(s.run.money).toBe(1e13);
      expect(E.cerfaGain(s)).toBe(0);
    }
  });
  it('rejects non-cells, pillars, locked rooms and decorative route stops', () => {
    const s = game(1);
    s.run.money = 1e10;
    for (const i of [-1, 0.5, NaN, Infinity, 6, 25]) expect(E.buyRoom(s, 'guichet', i)).toBe(false);
    expect(E.buyRoom(s, 'commission', 0)).toBe(false);
    E.buyRoom(s, 'guichet', 0);
    E.buyRoom(s, 'plante', 1);
    E.buyRoom(s, 'identite', 2);
    for (const i of [0.5, NaN, 6]) expect(E.moveRoom(s, 0, i)).toBe(false);
    E.setRoute(s, [0, 1, 0, 2, 0, 2, 2, 0, 2]);
    expect(s.run.route).toEqual([0, 2, 0, 2, 0]);
    E.moveRoom(s, 0, 1);
    expect(s.run.route).toEqual([1, 2, 1, 2, 1]);
    E.sellRoom(s, 2);
    expect(s.run.route).toEqual([1]);
  });
  it('rebuilds paid stops and restores the missing tail once the route limit rises', () => {
    const s = opening();
    s.laws.plan = 1;
    s.run.money = s.run.earned = E.REFORM_MIN;
    E.buyRoom(s, 'guichet', 1);
    E.buyUpgrade(s, 'reglement');
    const route = [0, 1, 0, 1, 0, 1];
    E.setRoute(s, route);
    E.reform(s, null, false);
    expect(E.applyBlueprint(s)).toBe(1);
    expect(s.run.money).toBeLessThan(E.roomCost(s, 'guichet'));
    s.run.money = 1000;
    expect(E.applyBlueprint(s)).toBe(1);
    expect(s.run.route).toEqual(route.slice(0, 5));
    E.buyUpgrade(s, 'reglement');
    E.applyBlueprint(s);
    expect(s.run.route).toEqual(route);
    expect(s.run.blueprint).toBeUndefined();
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
  it('makes revisits cost throughput, and allows a partial deposit on a crack', () => {
    const s = opening();
    s.run.money = 1e6;
    E.buyRoom(s, 'guichet', 19);
    E.setRoute(s, [0, 19, 0, 19, 0]);
    const d = E.derive(s);
    expect(d.bottleneck).toBe(0);
    expect(d.flow).toBeLessThan(d.arrivals);
    expect(d.main.value).toBe(0);
    s.laws.cautionnement = 1;
    expect(E.derive(s).main.value).toBeGreaterThan(0);
  });
});

describe('time and prestige', () => {
  it('caps absence once, ignores rollback, and never spends active zeal offline', () => {
    const s = opening(),
      d = E.derive(s);
    s.run.zealLeft = 10;
    const report = E.applyOffline(s, 86400000)!;
    expect(report.counted).toBe(E.offlineCapSeconds(s));
    expect(report.money).toBeCloseTo(d.income * report.counted * E.OFFLINE_RATE);
    expect(s.stats.playSeconds).toBe(0);
    expect(s.run.zealLeft).toBe(10);
    for (const now of [0, 86400000, NaN, Infinity]) expect(E.applyOffline(s, now)).toBeNull();
    E.advance(s, d, 15);
    expect(s.stats.earned - report.money).toBeCloseTo(d.income * (10 * E.ZEAL_BOOST + 5));
  });
  it('rejects invalid deltas and empty drawings', () => {
    const s = game(),
      d = E.derive(s);
    for (const dt of [-1, Infinity, NaN]) E.advance(s, d, dt);
    expect(E.tapStamp(s, d)).toBe(0);
    expect(E.catchInspector(s, d)).toBe(0);
    expect(s).toEqual(game());
  });
  it('requires offered, distinct decrees and preserves chapter progress through reform', () => {
    const s = game();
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
    expect(s.cerfa).toBe(1);
    expect(s.run.decrees).toEqual(offer.slice(0, 2));
    expect(E.reform(s, null, false)).toBeNull();
  });
  it('Big Bang clears the previous economy and keeps permanent progress', () => {
    const s = game(6);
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
      s.universe = universe - 1;
      s.chapterMinutes = E.goalOf(s);
      E.reform(s, null, true);
      expect(E.buyRoom(s, 'guichet', 0)).toBe(true);
      E.setRoute(s, [0]);
      const d = E.derive(s);
      expect(Number.isFinite(d.income)).toBe(true);
      expect(E.goalOf(s) / d.minutesPerSec).toBeGreaterThan(0);
      expect(E.goalOf(s) / d.minutesPerSec).toBeLessThan((30 * CHAPTERS[0].goal) / E.derive(opening()).minutesPerSec);
      expect(E.levelCost(s, 'guichet') / d.income).toBeLessThan(100);
      expect(E.quantaGain(s)).toBeGreaterThan(0);
    }
  });

  it('keeps the offered decrees stable if the presentation sorts or mutates a copy', () => {
    const s = game();
    const seen = E.rollOffer(s);
    const original = [...seen];
    seen.pop();
    expect(E.rollOffer(s)).toEqual(original);
  });
});

describe('constantes achetées juste après le Big Bang', () => {
  it('« raccourci » et « vide » agissent sur l’univers qui s’ouvre, pas sur une partie commencée', () => {
    const s = E.newGame(0);
    s.universe = 2; s.quanta = 1e6;
    const money = s.run.money;
    expect(E.buyConstant(s, 'vide')).toBe(true);
    expect(s.run.money).toBeCloseTo(money * 10);
    expect(E.buyConstant(s, 'raccourci')).toBe(true);
    expect(s.chapter).toBe(1);
    expect(s.run.grid.length).toBe(25);
    s.run.earned = 5;
    expect(E.buyConstant(s, 'raccourci')).toBe(true);
    expect(s.chapter).toBe(1);
  });
});
