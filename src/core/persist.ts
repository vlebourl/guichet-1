/** Where the game is kept. Pure logic over a key-value store, so that every accident can be replayed in a test. */
import { SAVE_VERSION } from './content';
import { parseSave, SAVE_KEY } from './save';
import type { GameState } from './types';

export const BACKUP_KEY = `${SAVE_KEY}.backup`;
/** Unreadable originals are kept here, never deleted by the game. */
export const QUARANTINE_KEY = `${SAVE_KEY}.illisible`;

export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type Damage = 'corrupt' | 'newer';
export type Found =
  | { kind: 'absent' }
  | { kind: 'ok'; state: GameState }
  /** The main save was unreadable or gone; the previous good one took over. */
  | { kind: 'restored'; state: GameState }
  | { kind: 'unreadable'; raw: string; reason: Damage }
  /** The browser refuses any access to its storage. */
  | { kind: 'blocked' };
/** 'lost': another tab wrote since our last read or write, nothing was written. */
export type Written = 'ok' | 'lost' | 'failed';

/** Merely reading `localStorage` throws when the browser forbids it. */
export function browserStore(): Store | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}
function damageOf(raw: string): Damage {
  try {
    const v = (JSON.parse(raw) as { version?: unknown } | null)?.version;
    return typeof v === 'number' && v > SAVE_VERSION ? 'newer' : 'corrupt';
  } catch { return 'corrupt'; }
}

export class Vault {
  /** Exact text of the main save as this tab last read or wrote it. */
  private last: string | null = null;
  /** Whether that text is a valid save, worth keeping as the backup. */
  private good = false;
  private count = 0;
  private readonly id = Math.random().toString(36).slice(2);
  /** Name of the last save written by this tab, stored inside it. */
  get mark(): string { return `${this.id}.${this.count}`; }

  constructor(private readonly store: Store | null) {}

  /** The saved game without any side effect, for a tab that must not touch it. */
  peek(now: number): GameState | null {
    try {
      const raw = this.store?.getItem(SAVE_KEY) ?? null;
      return raw === null ? null : parseSave(raw, now);
    } catch { return null; }
  }

  /** Whether the save on the disk is the one with this mark. */
  shows(mark: string): boolean {
    try { return !!this.store?.getItem(SAVE_KEY)?.includes(`"mark":"${mark}"`); } catch { return false; }
  }

  read(now: number): Found {
    const { store } = this;
    this.last = null; this.good = false;
    if (!store) return { kind: 'blocked' };
    let raw: string | null, spare: string | null;
    try { raw = store.getItem(SAVE_KEY); spare = store.getItem(BACKUP_KEY); } catch { return { kind: 'blocked' }; }
    this.last = raw;
    const state = raw === null ? null : parseSave(raw, now);
    if (state) { this.good = true; return { kind: 'ok', state }; }
    const reason = raw === null ? 'corrupt' : damageOf(raw);
    const safe = raw === null || this.quarantine(raw);
    // A save from a newer version is intact: an old backup must not replace it silently.
    const old = reason === 'corrupt' && safe && spare !== null ? parseSave(spare, now) : null;
    if (old) return { kind: 'restored', state: old };
    return raw === null ? { kind: 'absent' } : { kind: 'unreadable', raw, reason };
  }

  /** Keeps a copy of an unreadable original. Two different ones never overwrite each other. */
  private quarantine(raw: string): boolean {
    try {
      for (let i = 1; ; i++) {
        const key = i === 1 ? QUARANTINE_KEY : `${QUARANTINE_KEY}.${i}`, there = this.store!.getItem(key);
        if (there === raw) return true;
        if (there === null) { this.store!.setItem(key, raw); return this.store!.getItem(key) === raw; }
      }
    } catch { return false; }
  }

  /**
   * Compares before writing: whoever wrote since our last look wins and we stop.
   * The mark makes each text unique, so that two tabs with the same state are told apart.
   */
  write(s: GameState): Written {
    const { store } = this;
    if (!store) return 'failed';
    try {
      const there = store.getItem(SAVE_KEY);
      if (there !== null && there !== this.last) return 'lost';
      if (there !== null && this.good) {
        try { store.setItem(BACKUP_KEY, there); } catch { /* the save itself matters more than its copy */ }
      }
      this.count++;
      const next = JSON.stringify({ ...s, mark: this.mark });
      store.setItem(SAVE_KEY, next);
      this.last = next; this.good = true;
      return 'ok';
    } catch { return 'failed'; }
  }
}

/**
 * Splits real time since the last simulated instant. `mark` only moves forward: while the clock is behind it,
 * the seconds actually played push it further, so a clock set back then forward never pays the same hour twice.
 */
export function creditTime(mark: number, wall: number, dt: number): { mark: number; away: number } {
  if (!Number.isFinite(wall) || wall < mark) return { mark: mark + dt * 1000, away: 0 };
  return { mark: wall, away: (wall - mark) / 1000 };
}
