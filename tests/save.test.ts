import { expect, it } from 'vitest';
import { applyOffline, autoPlan, derive, serviceCost, newGame } from '../src/core/engine';
import { exportCode, importCode, parseSave } from '../src/core/save';
import { SAVE_VERSION } from '../src/core/content';

it('round trips a Unicode code including daily drawings and constants, without offline rewards', () => {
  const s = newGame(10);
  s.seen = ['réforme', 'activité'];
  s.daily.push({ date: '2026-12-22', medal: 3, best: 341, route: [1, 2, 1] });
  s.universe = 340;
  s.constants.entropie = 320;
  s.quanta = 5;
  s.quantaTotal = 1e15;
  const now = 86400000;
  const copy = importCode(exportCode(s), now)!;
  expect(copy).toEqual({ ...s, lastSeen: now });
  expect(applyOffline(copy, now)).toBeNull();
  expect(importCode('bad code!', now)).toBeNull();
});
it('rejects malformed or future saves and fills missing fields of old ones', () => {
  for (const raw of [
    'null',
    '[]',
    '{',
    '{"version":1,"run":true,"stats":[]}',
    JSON.stringify({ ...newGame(0), version: SAVE_VERSION + 1 }),
  ]) {
    expect(parseSave(raw, 0)).toBeNull();
  }
  expect(parseSave('{"version":1,"run":{},"stats":{}}', 42)).toBeNull();
  expect(parseSave('{"version":2,"run":{},"stats":{}}', 42)).toEqual(newGame(42));
});
it('discards unknown, locked and blocked rooms and illegal route positions before deriving income', () => {
  const raw = {
    version: SAVE_VERSION,
    stats: { reforms: 3 },
    chapter: 1,
    run: {
      grid: ['unknown', 'guichet', 'plante', 'toString', 'temps', 'attente', 'guichet'].map((room) => ({ room })),
      route: [-1, 0, 1, 1, 2, 3, 4, 5, 6, 1.5, 999],
      decrees: ['unknown', 'audit', 'audit', 'horaires'],
      levels: { guichet: -1, plante: 1, attente: 1, temps: 1 },
      projects: ['chaises', 'foo', 'chaises', 'infini'],
      agents: 2,
      manual: true,
    },
  };
  const s = parseSave(JSON.stringify(raw), 0)!;
  expect(s.run.grid.filter(Boolean)).toHaveLength(3);
  expect(s.run.route).toEqual([0, 1]);
  expect(s.run.projects).toEqual(['chaises']);
  expect(s.run.decrees).toEqual(['audit']);
  expect(derive(s).income).toBeGreaterThan(0);
});
it('bounds all multipliers and prices for extreme imports', () => {
  const s = parseSave(
    '{"version":2,"stats":{},"chapter":6,"universe":1e300,"constants":{"lumiere":1e300,"planck":1e300,"entropie":1e300},"run":{"money":1e999,"levels":{"temps":1e300},"grid":[{"room":"temps"}],"route":[0]}}',
    0
  )!;
  const d = derive(s);
  for (const x of [s.run.money, d.income, d.minutesPerSec, serviceCost(s, 'guichet')]) expect(Number.isFinite(x)).toBe(true);
});

it('keeps the automatic building and the manual route through a save', () => {
  const s = newGame(0);
  s.run.levels.guichet = 25;
  s.run.levels.photocopieuse = 4;
  s.stats.reforms = 2;
  autoPlan(s);
  s.run.manual = true;
  s.run.route = [1, 0, 2];
  expect(parseSave(JSON.stringify(s), 100)).toEqual(s);
});
