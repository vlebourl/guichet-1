import { expect, it } from 'vitest';
import { medal, puzzleFor, reconcileDaily, scoreDaily, shareText, solveDaily } from '../src/daily/daily';
import { simulateRoute } from '../src/core/engine';

it('uses a local calendar day, including leap days and the year boundary', () => {
  const p = puzzleFor(new Date(2026, 11, 22, 0, 1));
  expect(p.date).toBe('2026-12-22');
  expect(p.number).toBe(1);
  expect(puzzleFor(new Date(2026, 11, 22, 23, 59))).toEqual(p);
  expect(puzzleFor(new Date(2027, 0, 1)).number).toBe(11);
  expect(puzzleFor(new Date(2028, 2, 1)).number - puzzleFor(new Date(2028, 1, 28)).number).toBe(2);
});
it('requires a valid route and survival all the way to the exit', () => {
  const p = puzzleFor(new Date(2026, 11, 22));
  const i = p.ctx.grid.findIndex(Boolean);
  for (const route of [[], [i, i], [-1, i], [p.ctx.grid.indexOf(null)], [NaN], Array(20).fill(i)]) {
    expect(scoreDaily(p, route)).toMatchObject({ minutes: 0, survived: false });
  }
  expect(scoreDaily({ ...p, patience: 1 }, [i])).toMatchObject({ minutes: 0, survived: false });
});
it('offers varied nontrivial drawings with a reproducible score above row-order play', () => {
  const rules = new Set<string>();
  for (let i = 0; i < 60; i++) {
    const p = puzzleFor(new Date(2026, 11, 22 + i));
    const cells = p.ctx.grid.flatMap((t, j) => (t ? [j] : []));
    expect(p.ctx.grid).toHaveLength(25);
    expect(cells.length).toBeGreaterThanOrEqual(9);
    expect(cells.length).toBeLessThanOrEqual(13);
    expect(Object.values(p.ctx.levels).every((n) => n === 1)).toBe(true);
    rules.add(p.ctx.rule);
    const best = solveDaily(p);
    expect(best.route.length).toBeGreaterThanOrEqual(6);
    expect(best.route.length).toBeLessThanOrEqual(p.maxRoute);
    expect(scoreDaily(p, best.route)).toEqual({ minutes: best.minutes, stamps: best.route.length, survived: true });
    expect(best.minutes).toBe(Math.floor(simulateRoute(p.ctx, best.route, p.patience).minutes));
    for (let k = 1; k <= p.maxRoute; k++) expect(scoreDaily(p, cells.slice(0, k)).minutes).toBeLessThan(best.minutes / 2);
  }
  expect(rules.size).toBeGreaterThanOrEqual(3);
});
it('shares only the issue, lost minutes and medal', () => {
  const p = puzzleFor(new Date(2026, 11, 22));
  expect([0, 5, 60, 85, 100, 101].map((n) => medal(n, 100))).toEqual([0, 1, 2, 3, 4, 4]);
  const s = { survived: true, minutes: 1234, stamps: 8 };
  expect(shareText(p, s, 3, 'fr')).toBe('Guichet 1 #1 · 1234 min perdues · ■■■□');
  expect(shareText(p, s, 4, 'en')).toBe('Guichet 1 #1 · 1234 min lost · ■■■■');
});

it('replays a saved daily drawing before awarding a medal under updated rules', () => {
  const p = puzzleFor(new Date(2026, 11, 22));
  const win = solveDaily(p);
  const old = { date: '2026-12-21', route: [100], medal: 4, best: 1e6 };
  const records = [old, { date: p.date, route: win.route, medal: 4, best: 1e6 }];
  expect(reconcileDaily(p, records)).toBe(true);
  expect(records[1].best).toBe(win.minutes);
  expect(reconcileDaily(p, records, win.minutes - 1)).toBe(true);
  expect(records[1].medal).toBe(4);
  expect(reconcileDaily(p, records, win.minutes - 1)).toBe(false);
  records[1].route = [-1];
  expect(reconcileDaily(p, records)).toBe(true);
  expect(records).toEqual([old]);
});
