/** One tab at a time holds the save. Web Locks when the browser has them, a call over the counter otherwise. */
import { SAVE_KEY } from './core/save';

/** Long enough for a reloading page to let go of its own lock. */
const PATIENCE_MS = 500;
const YIELD_MS = 1000;
const FALLBACK_MS = 150;
type Call = 'who' | 'here' | 'yield' | 'gone';
/** `mark` names the last save of the leaving tab: storage reaches the other tabs a little after messages do. */
interface Word { call: Call; mark?: string }

export class Seat {
  held = false;
  private free: (() => void) | null = null;
  private desk: BroadcastChannel | null = null;
  private waiting: ((heard: Word) => void) | null = null;

  /** `onYield` runs while this tab still holds the save: last chance to write, returns the mark. `onLost` runs after. */
  constructor(private readonly onYield: () => string, private readonly onLost: () => void) {
    try {
      this.desk = new BroadcastChannel(SAVE_KEY);
      this.desk.onmessage = (e: MessageEvent<Word>) => this.hear(e.data);
    } catch { /* then the comparison made before each write is the only guard */ }
  }

  /** Takes the seat if it is empty. */
  async hold(): Promise<boolean> {
    if (this.held) return true;
    const got = await this.request(PATIENCE_MS);
    if (got !== 'unsupported') return got;
    this.held = (await this.call('who', 'here', FALLBACK_MS)) === null;
    return this.held;
  }
  /** Asks the other tab to save and leave, then takes the seat whatever it answers. Returns the mark of its last save. */
  async take(): Promise<string | undefined> {
    if (this.held) return undefined;
    const left = this.call('yield', 'gone', YIELD_MS);
    const got = await this.request(YIELD_MS);
    if (got === false && (await this.request(0)) !== true) this.held = true;
    const word = await left;
    this.held = true;
    return word?.mark;
  }
  /** Another tab wrote in spite of everything: step back. */
  drop(): void {
    if (!this.held) return;
    this.held = false;
    this.free?.(); this.free = null;
    this.onLost();
  }

  private say(word: Word): void { this.desk?.postMessage(word); }
  private hear(word: Word): void {
    this.waiting?.(word);
    if (!this.held) return;
    if (word.call === 'who') this.say({ call: 'here' });
    if (word.call === 'yield') { const mark = this.onYield(); this.say({ call: 'gone', mark }); this.drop(); }
  }
  /** Null when nobody answers in time. */
  private call(call: Call, answer: Call, ms: number): Promise<Word | null> {
    if (!this.desk) return Promise.resolve(null);
    return new Promise((done) => {
      const end = (word: Word | null) => { clearTimeout(id); this.waiting = null; done(word); };
      const id = setTimeout(() => end(null), ms);
      this.waiting = (heard) => { if (heard.call === answer) end(heard); };
      this.say({ call });
    });
  }
  /** patience 0 = steal. The lock lives as long as the inner promise. */
  private request(patience: number): Promise<boolean | 'unsupported'> {
    const locks = globalThis.navigator?.locks;
    if (!locks?.request) return Promise.resolve('unsupported');
    return new Promise((done) => {
      let granted = false;
      const stop = new AbortController(), id = patience ? setTimeout(() => stop.abort(), patience) : 0;
      const keep = () => new Promise<void>((free) => {
        clearTimeout(id); granted = true; this.held = true; this.free = free; done(true);
      });
      const fail = (e: unknown) => {
        clearTimeout(id);
        if (granted) { this.free = null; if (this.held) { this.held = false; this.onLost(); } } // stolen
        else done(stop.signal.aborted ? false : (e as Error)?.name === 'AbortError' ? false : 'unsupported');
      };
      try { locks.request(SAVE_KEY, patience ? { signal: stop.signal } : { steal: true }, keep).catch(fail); } catch (e) { fail(e); }
    });
  }
}
