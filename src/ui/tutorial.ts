/** Non-blocking first minute: the current step is read from the state, never stored. */
import { cerfaGain, countRoom, roomCost } from '../core/engine';
import { ROOMS } from '../core/content';
import type { GameState } from '../core/types';

/** The last two are single reminders, given long after the first minute, when they become useful. */
export type TutorialStep = 'place' | 'route' | 'money' | 'stamp' | 'second' | 'retrace' | 'patience' | 'order' | 'reform';
export const TUTORIAL_DONE = 'tuto.done';

export function tutorialStep(s: GameState): TutorialStep | null {
  if (s.seen.includes(TUTORIAL_DONE)) {
    if (!s.seen.includes('tuto.order') && new Set(s.run.grid.flatMap((t) => (t ? [t.room] : []))).size >= 3) return 'order';
    if (!s.seen.includes('tuto.reform') && !s.stats.reforms && cerfaGain(s) > 0) return 'reform';
    return null;
  }
  const stops = s.run.grid.filter((t) => t && !ROOMS[t.room].passive).length;
  if (!stops) return 'place';
  if (stops === 1) {
    if (!s.run.route.length) return 'route';
    if (s.run.earned < 1) return 'money';
    return s.run.money < roomCost(s, 'guichet') && countRoom(s, 'guichet') < 2 ? 'stamp' : 'second';
  }
  return s.run.route.length < 2 ? 'retrace' : 'patience';
}
