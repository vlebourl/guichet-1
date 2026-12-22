/** Interfaces between modules. Each module has one owner; change this file only in agreement with the integrator. */
import type { ConstantId, DecreeId, Derived, GameState, LawId, ProjectId, RoomId, RouteContext, RuleId, UpgradeId, VisitorId } from './core/types';

// ---------- src/render/board.ts : export function createBoard(canvas, host): Board ----------
export interface BoardHost {
  state(): GameState;
  derived(): Derived;
  onStamp(): number;                   // returns the money gained, shown as a floating figure
  /** Called continuously while drawing (final=false) then once on release (final=true). */
  onRoute(route: number[], final: boolean): void;
  /** May this room still be added at the end of this route? */
  accepts(route: number[], tile: number): boolean;
  onInspector(): number;               // the player caught the inspector; returns the money gained
  sfx(name: SfxName, intensity?: number): void;
  money(x: number): string;
}
/** The whole plan is one big button, until `run.manual` hands the pen to the player. */
export interface Board {
  /** Serves one visitor from one end of the building to the other. */
  stamp(): void;
  /** The clerk at the last counter of the route speaks up, for the joke everybody must catch. */
  say(text: string): void;
  /** Something has just been improved: its rooms jump. */
  bump(room: RoomId): void;
  /** Keyboard: one more step with the pen. */
  activate(tile: number): boolean;
  /** Draws one frame. dt in seconds. Called from the single app rAF loop. */
  frame(dt: number, now: number): void;
  resize(): void;                      // reads the canvas CSS size and devicePixelRatio
  /** Sends the simplification inspector across the building, with what his bubble says; false when already there. */
  spawnInspector(say?: string): boolean;
  /** Rubber-stamp celebration across the whole board (promotion, reform, achievement). */
  celebrate(text: string): void;
  destroy(): void;
}

// ---------- src/audio/audio.ts : export function createAudio(): Audio1 ----------
export type SfxName =
  | 'stamp' | 'cash' | 'crack' | 'place' | 'remove' | 'step' | 'undo' | 'deny' | 'buy' | 'bell'
  | 'zeal' | 'inspector' | 'reform' | 'promotion' | 'achievement' | 'bigbang' | 'page';
export interface Audio1 {
  /** Must be called from a user gesture. Idempotent. */
  unlock(): void;
  play(name: SfxName, intensity?: number): void;
  setVolumes(sound: number, music: number): void;
  /** 0 = village hall, 6 = office of creation; the hold music mutates with the chapter. */
  setChapter(chapter: number): void;
  setHidden(hidden: boolean): void;
}

// ---------- src/daily/daily.ts ----------
export interface DailyPuzzle {
  date: string;                        // YYYY-MM-DD, local date of the player
  number: number;                      // 1 on 2026-12-22
  ctx: RouteContext;                   // fixed grid, self-contained, chapter-independent
  patience: number;
  maxRoute: number;
}
export interface DailyScore { minutes: number; stamps: number; survived: boolean }
/*
 export function puzzleFor(date: Date): DailyPuzzle
 export function scoreDaily(p: DailyPuzzle, route: number[]): DailyScore     // survived=false scores 0
 export function solveDaily(p: DailyPuzzle): { route: number[]; minutes: number }   // beam search, < 150 ms on a phone
 export function medal(minutes: number, best: number): 0 | 1 | 2 | 3 | 4     // 4 = beats or equals the Minister
 export function shareText(p: DailyPuzzle, s: DailyScore, medal: number, lang: 'fr' | 'en'): string   // no spoilers
*/

// ---------- src/i18n/content.ts : export const CONTENT: Record<'fr'|'en', ContentStrings> ----------
export interface ContentStrings {
  rooms: Record<RoomId, { name: string; short: string; effect: string; flavor: string }>;
  /** One-off decisions, Paperclips style. effect: the result in six words at most. */
  projects: Record<ProjectId, { name: string; effect: string; flavor: string }>;
  /** One sentence (90 characters at most) shown when a thing first appears: agents, equation, room.<id>, guichet2, projects, patience, inspector, minutes, reform, daily, pen, decrees. */
  reveals: Record<string, string>;
  /** Obsolete (docs/SIMPLICITE.md): kept only until src/ui/panels/Rules.tsx stops reading it. */
  upgrades: Record<UpgradeId, { name: string; effect: string; flavor: string }>;
  laws: Record<LawId, { name: string; effect: string; flavor: string }>;
  constants: Record<ConstantId, { name: string; effect: string; flavor: string }>;
  /** Name and one-sentence rule of each foreign physical law (universe 2+), by RuleId. */
  foreignRules: Record<RuleId, { name: string; rule: string }>;
  decrees: Record<DecreeId, { name: string; effect: string; flavor: string }>;
  visitors: Record<VisitorId, { name: string; flavor: string }>;
  chapters: { name: string; place: string; rule: string; intro: string; promoted: string }[];   // 7 entries
  achievements: Record<string, { name: string; how: string }>;                                  // ids of src/core/achievements.ts
  /** Short notes shown in the ticker, some per chapter: index 0 = any chapter, 1..7 = chapters. */
  ticker: string[][];
  /** Complaints shouted by a visitor who cracks. */
  cracks: string[];
  ending: string[];                                                                             // successive cards of the Big Bang
}
