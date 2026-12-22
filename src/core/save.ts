import { SAVE_VERSION } from './content';
import { newGame } from './engine';
import type { GameState } from './types';

export const SAVE_KEY = 'guichet1.save';
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Fills fields missing from an older save with their defaults, recursively. */
function fill<T>(base: T, saved: unknown): T {
  if (!isObj(base)) return saved === undefined || saved === null || typeof saved !== typeof base ? base : (saved as T);
  if (!isObj(saved)) return base;
  const out: Record<string, unknown> = { ...saved };
  for (const k of Object.keys(base)) out[k] = Array.isArray((base as any)[k]) ? (Array.isArray(saved[k]) ? saved[k] : (base as any)[k]) : fill((base as any)[k], saved[k]);
  return out as T;
}
export function parseSave(json: string, now: number): GameState | null {
  try {
    const raw = JSON.parse(json);
    if (!isObj(raw) || typeof raw.version !== 'number' || raw.version > SAVE_VERSION || !isObj(raw.run)) return null;
    const s = fill(newGame(now), raw);
    return Number.isFinite(s.run.money) && Array.isArray(s.run.grid) ? s : null;
  } catch { return null; }
}
export function load(now: number): GameState | null {
  const j = localStorage.getItem(SAVE_KEY);
  return j ? parseSave(j, now) : null;
}
export function save(s: GameState, now: number): void {
  s.lastSeen = now;
  localStorage.setItem(SAVE_KEY, JSON.stringify(s));
}
export const exportCode = (s: GameState) => 'G1-' + btoa(unescape(encodeURIComponent(JSON.stringify(s))));
export function importCode(code: string, now: number): GameState | null {
  try { return parseSave(decodeURIComponent(escape(atob(code.trim().replace(/^G1-/, '')))), now); } catch { return null; }
}
