import type { Derived, GameState } from './types';
type Test = (s: GameState, d: Derived) => boolean;
/** Each achievement gives +2 % fees. Texts live in src/i18n/content.ts under the same id. */
export const ACHIEVEMENTS: Record<string, Test> = {
  premier: (s) => s.stats.earned >= 10,
  route5: (s) => s.stats.longestRoute >= 5,
  route10: (s) => s.stats.longestRoute >= 10,
  route15: (s) => s.stats.longestRoute >= 15,
  route20: (s) => s.stats.longestRoute >= 20,
  route30: (s) => s.stats.longestRoute >= 30,
  taps100: (s) => s.stats.taps >= 100,
  taps1000: (s) => s.stats.taps >= 1000,
  taps10000: (s) => s.stats.taps >= 10000,
  crack1: (s) => s.stats.cracks >= 1,
  crack1000: (s) => s.stats.cracks >= 1000,
  crackall: (_, d) => d.valid && d.crackShare > 0.999,
  zen: (s, d) => d.valid && d.crackShare === 0 && s.run.route.length >= 10,
  rasoir: (_, d) => d.valid && d.main.crackAt < 0 && d.main.patienceLeft < 1,
  visiteurs1k: (s) => s.stats.visitors >= 1e3,
  visiteurs1m: (s) => s.stats.visitors >= 1e6,
  humanite: (s) => s.stats.visitors >= 8.2e9,
  inspecteur1: (s) => s.stats.inspectors >= 1,
  inspecteur25: (s) => s.stats.inspectors >= 25,
  siecle: (s) => s.stats.minutes >= 365.25 * 1440 * 100,
  dinosaures: (s) => s.stats.minutes >= 66e6 * 365.25 * 1440,
  reforme1: (s) => s.stats.reforms >= 1,
  reforme10: (s) => s.stats.reforms >= 10,
  reforme50: (s) => s.stats.reforms >= 50,
  chapitre2: (s) => s.chapter >= 1 || s.universe > 1,
  chapitre3: (s) => s.chapter >= 2 || s.universe > 1,
  chapitre4: (s) => s.chapter >= 3 || s.universe > 1,
  chapitre5: (s) => s.chapter >= 4 || s.universe > 1,
  chapitre6: (s) => s.chapter >= 5 || s.universe > 1,
  chapitre7: (s) => s.chapter >= 6 || s.universe > 1,
  bigbang: (s) => s.ended,
  a38: (_, d) => d.main.steps.filter((x) => x.room === 'a38' && x.pay > 0).length >= 3,
  jungle: (s) => s.run.grid.filter((t) => t?.room === 'plante').length >= 4,
  ferme3: (_, d) => d.main.steps.filter((x) => x.room === 'ferme').length >= 3,
  dejavu: (_, d) => d.main.steps.some((x) => x.seenBefore >= 4),
  quotidien1: (s) => s.daily.length >= 1,
  quotidien7: (s) => s.daily.length >= 7,
  ministre: (s) => s.daily.some((d) => d.medal === 4),
  complet: (s) => s.run.grid.filter(Boolean).length >= 28,
  milliard: (s) => s.stats.earned >= 1e9,
};
export function checkAchievements(s: GameState, d: Derived): string[] {
  const fresh = Object.keys(ACHIEVEMENTS).filter((id) => !s.achievements.includes(id) && ACHIEVEMENTS[id](s, d));
  s.achievements.push(...fresh);
  return fresh;
}
