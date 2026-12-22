import { CHAPTERS, COLS, CONSTANTS, CONSTANT_IDS, DECREES, LAWS, LAW_IDS, ROOMS, ROOM_IDS, SAVE_VERSION, PROJECTS } from './content';
import { arrange, cleanRoute, MAX_LEVEL, newGame, newRun } from './engine';
import type { DailyRecord, DecreeId, GameState, ProjectId, RoomId, RunState } from './types';

// The old game, backup and any old tabs keep their own namespace untouched.
export const LEGACY_SAVE_KEY = 'guichet1.save';
export const SAVE_KEY = 'guichet1.save.v2';
type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj => (!!x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : {});
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
/** A finite number within bounds, or the default. */
const n = (x: unknown, def: number, min = 0, max = 1e300) =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : def;
const int = (x: unknown, def: number, min: number, max: number) => Math.floor(n(x, def, min, max));
const bool = (x: unknown, def: boolean) => (typeof x === 'boolean' ? x : def);
const strings = (x: unknown, max: number) => [...new Set(arr(x).filter((v): v is string => typeof v === 'string' && v.length < 64))].slice(0, max);
const decrees = (x: unknown, max: number) => strings(x, Infinity).filter((d): d is DecreeId => (DECREES as string[]).includes(d)).slice(0, max);
const isRoom = (x: unknown): x is RoomId => typeof x === 'string' && Object.hasOwn(ROOMS, x);
const tiles = (x: unknown, size: number) => arr(x).filter((t): t is number => Number.isInteger(t) && (t as number) >= 0 && (t as number) < size).slice(0, 200);
const numbers = <K extends string>(keys: readonly K[], x: unknown, def: Record<K, number>, min: number, max: (k: K) => number) => {
  const o = obj(x);
  return Object.fromEntries(keys.map((k) => [k, int(o[k], def[k], min, max(k))])) as Record<K, number>;
};

/**
 * Rebuilds a state field by field from untrusted JSON: missing fields take their default,
 * unknown rooms, tiles and ids are dropped, numbers are clamped. Never throws.
 */
export function parseSave(json: string, now: number): GameState | null {
  let raw: Obj;
  try { raw = obj(JSON.parse(json)); } catch { return null; }
  if (raw.version !== SAVE_VERSION || obj(raw.run) !== raw.run || obj(raw.stats) !== raw.stats) return null;
  const base = newGame(now);
  const chapter = int(raw.chapter, 0, 0, CHAPTERS.length - 1);
  const ch = CHAPTERS[chapter], size = COLS * 7;
  const laws = numbers(LAW_IDS, raw.laws, base.laws, 0, (k) => LAWS[k].max);

  const constants = numbers(CONSTANT_IDS, raw.constants, base.constants, 0, k => Math.min(Number.MAX_SAFE_INTEGER, CONSTANTS[k].max));
  const universe = int(raw.universe, 1, 1, Number.MAX_SAFE_INTEGER);
  const available = (id: RoomId) => ROOMS[id].chapter <= chapter || universe > 1;
  const r = obj(raw.run), fresh = newRun(chapter, laws);
  const savedGrid = arr(r.grid);
  const run: RunState = {
    ...fresh,
    money: n(r.money, fresh.money), earned: n(r.earned, 0), seconds: n(r.seconds, 0),
    grid: Array.from({length:size},()=>null).map((_, i) => {
      const id = obj(savedGrid[i]).room;
      return isRoom(id) && available(id) && !ch.blocked.includes(i) ? { room: id } : null;
    }),
    levels: numbers(ROOM_IDS, r.levels, fresh.levels, 0, (id) => available(id)?MAX_LEVEL:0),
    projects: strings(r.projects,100).filter((k): k is ProjectId=>Object.hasOwn(PROJECTS,k)&&PROJECTS[k as ProjectId].chapter<=chapter),
    agents: int(r.agents,0,0,MAX_LEVEL), manual: bool(r.manual,false)&&n(obj(raw.stats).reforms,0)>=2,
    decrees: decrees(r.decrees, 1 + constants.hasard),
  };
  run.levels.guichet=Math.max(1,run.levels.guichet);
  const st = obj(raw.stats), se = obj(raw.settings), d = base.settings;
  const s: GameState = {
    version: SAVE_VERSION, run, chapter, laws,
    chapterMinutes: n(raw.chapterMinutes, 0), universe, constants,
    quanta: Math.floor(n(raw.quanta, 0)), quantaTotal: Math.floor(n(raw.quantaTotal, 0)), ended: bool(raw.ended, false),
    cerfa: Math.floor(n(raw.cerfa, 0)), cerfaTotal: Math.floor(n(raw.cerfaTotal, 0)),
    offer: decrees(raw.offer, 4), achievements: strings(raw.achievements, 200), seen: strings(raw.seen, 500),
    daily: arr(raw.daily).map(obj).filter((x) => typeof x.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(x.date))
      .map((x): DailyRecord => ({ date: x.date as string, best: n(x.best, 0), medal: int(x.medal, 0, 0, 4), route: tiles(x.route, 200) })),
    stats: Object.fromEntries(Object.keys(base.stats).map((k) => [k, n(st[k], 0)])) as unknown as GameState['stats'],
    settings: {
      lang: se.lang === 'en' ? 'en' : se.lang === 'fr' ? 'fr' : d.lang,
      sound: n(se.sound, d.sound, 0, 1), music: n(se.music, d.music, 0, 1),
      haptics: bool(se.haptics, d.haptics), reducedMotion: bool(se.reducedMotion, d.reducedMotion), dark: bool(se.dark, d.dark),
    },
    lastSeen: n(raw.lastSeen, now, 0, 1e15), seed: int(raw.seed, base.seed, -(2 ** 31), 2 ** 31 - 1),
  };
  arrange(s);
  s.run.route = cleanRoute(s, tiles(r.route, size));
  if(!s.run.route.length&&!s.run.manual)s.run.route=[s.run.grid.findIndex(t=>t?.room==='guichet')];
  return s;
}
export const exportCode = (s: GameState) => 'G1-' + btoa(unescape(encodeURIComponent(JSON.stringify(s))));
/** An imported code earns no offline time: it restarts from now. */
export function importCode(code: string, now: number): GameState | null {
  try {
    const s = parseSave(decodeURIComponent(escape(atob(code.trim().replace(/^G1-/, '')))), now);
    if (s) s.lastSeen = now;
    return s;
  } catch { return null; }
}
