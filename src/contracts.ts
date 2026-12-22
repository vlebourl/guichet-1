/** Interfaces between modules. Each module has one owner; change this file only in agreement with the integrator. */
import type { ConstantId, DecreeId, Derived, GameState, LawId, RoomId, RouteContext, RuleId, UpgradeId, VisitorId } from './core/types';

// ---------- src/render/board.ts : export function createBoard(canvas, host): Board ----------
export type Tool =
  | { kind: 'stamp' }                  // default: tap a counter = slam the stamp; drag a room = move it
  | { kind: 'route' }                  // finger draws the route through rooms
  | { kind: 'place'; room: RoomId }    // tap a free tile to build
  | { kind: 'sell' };                  // tap a room to remove it
export interface BoardHost {
  state(): GameState;
  derived(): Derived;
  /** Route to preview while the finger is drawing; the host recomputes nothing. */
  onStamp(tile: number): number;       // returns the money gained, shown as a floating figure
  onPlace(tile: number, room: RoomId): boolean;
  onMove(from: number, to: number): boolean;
  onSell(tile: number): boolean;
  /** Called continuously while drawing (final=false) then once on release (final=true). */
  onRoute(route: number[], final: boolean): void;
  onInspector(): number;               // the player caught the inspector; returns the money gained
  /** The board asks for a room sheet (tap on a non-route room, or long press without moving). */
  onInspect(tile: number): void;
  sfx(name: SfxName, intensity?: number): void;
  money(x: number): string;
}
export interface Board {
  setTool(t: Tool): void;
  /** Draws one frame. dt in seconds. Called from the single app rAF loop. */
  frame(dt: number, now: number): void;
  resize(): void;                      // reads the canvas CSS size and devicePixelRatio
  /** Sends the simplification inspector across the building; no-op when already there. */
  spawnInspector(): void;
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
  tutorial: { id: string; text: string }[];
}
