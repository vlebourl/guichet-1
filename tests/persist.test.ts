import { afterEach, expect, it, vi } from 'vitest';
import { applyOffline, derive, newGame } from '../src/core/engine';
import { SAVE_VERSION } from '../src/core/content';
import { BACKUP_KEY, browserStore, creditTime, QUARANTINE_KEY, Vault, type Store } from '../src/core/persist';
import { SAVE_KEY } from '../src/core/save';

afterEach(() => vi.unstubAllGlobals());

function shelf(start: Record<string, string> = {}) {
  const data = new Map(Object.entries(start));
  let room = Infinity;
  const store: Store = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      let total = k.length + v.length;
      for (const [a, b] of data) if (a !== k) total += a.length + b.length;
      if (total > room) throw new DOMException('full', 'QuotaExceededError');
      data.set(k, v);
    },
    removeItem: (k) => { data.delete(k); },
  };
  return { data, store, fill: (n: number) => { room = n; } };
}
const rich = (money: number, at = 1000) => { const s = newGame(at); s.run.money = money; return s; };
const kept = (raw: string | undefined) => (JSON.parse(raw!) as { run: { money: number } }).run.money;
const text = (money: number) => JSON.stringify(rich(money));
const NEWER = JSON.stringify({ ...newGame(0), version: SAVE_VERSION + 1 });

it('tells an absent save from an unreadable one, and round trips a good one', () => {
  const { store } = shelf(), v = new Vault(store);
  expect(v.read(5)).toEqual({ kind: 'absent' });
  const s = rich(42);
  expect(v.write(s)).toBe('ok');
  expect(new Vault(store).read(5)).toEqual({ kind: 'ok', state: s });
});
it('keeps the simulated instant when saving, so that the absence is still credited later', () => {
  const { store } = shelf(), v = new Vault(store), s = newGame(1000);
  s.run.agents=1;
  v.read(1000); v.write(s);
  const found = new Vault(store).read(7_201_000);
  if (found.kind !== 'ok') throw new Error(found.kind);
  expect(found.state.lastSeen).toBe(1000);
  expect(applyOffline(found.state, 7_201_000)!.money).toBeGreaterThan(0);
  expect(applyOffline(found.state, 7_201_000)).toBeNull();
});
it('never writes over a save made by another tab', () => {
  const { data, store } = shelf({ [SAVE_KEY]: text(1) }), old = new Vault(store), recent = new Vault(store);
  old.read(0); recent.read(0);
  expect(recent.write(rich(500))).toBe('ok');
  expect(old.write(rich(2))).toBe('lost');
  expect(kept(data.get(SAVE_KEY))).toBe(500);
  // Reading again is the only way back in.
  old.read(0);
  expect(old.write(rich(501))).toBe('ok');
  expect(recent.write(rich(3))).toBe('lost');
});
it('tells two tabs apart even when they save exactly the same state', () => {
  const { store } = shelf(), a = new Vault(store), b = new Vault(store);
  a.read(0); a.write(rich(7)); b.read(0);
  expect(b.write(rich(7))).toBe('ok');
  expect(a.write(rich(7))).toBe('lost');
});
it('loses the race when another tab creates the first save', () => {
  const { store } = shelf(), a = new Vault(store), b = new Vault(store);
  a.read(0); b.read(0);
  expect(a.write(rich(1))).toBe('ok');
  expect(b.write(rich(2))).toBe('lost');
});
it('leaves an unreadable save untouched and copies it aside', () => {
  for (const [raw, reason] of [['{"version":1,"run":{"money":12', 'corrupt'], ['', 'corrupt'], ['null', 'corrupt'], [NEWER, 'newer']] as const) {
    const { data, store } = shelf({ [SAVE_KEY]: raw });
    expect(new Vault(store).read(0)).toEqual({ kind: 'unreadable', raw, reason });
    expect(data.get(SAVE_KEY)).toBe(raw);
    expect(data.get(QUARANTINE_KEY)).toBe(raw);
  }
});
it('starts again only on request, with the original still aside and never taken for a backup', () => {
  const { data, store } = shelf({ [SAVE_KEY]: '{broken' }), v = new Vault(store);
  v.read(0);
  expect(v.write(rich(1))).toBe('ok');
  expect(data.get(QUARANTINE_KEY)).toBe('{broken');
  expect(data.has(BACKUP_KEY)).toBe(false);
});
it('keeps every different unreadable original, once', () => {
  const { data, store } = shelf({ [SAVE_KEY]: '{one' });
  new Vault(store).read(0); new Vault(store).read(0);
  data.set(SAVE_KEY, '{two'); new Vault(store).read(0);
  expect([...data.values()].sort()).toEqual(['{one', '{two', '{two']);
});
it('rotates the previous good save and restores it when the main one is corrupt or gone', () => {
  const { data, store } = shelf(), v = new Vault(store);
  v.read(0); v.write(rich(10)); v.write(rich(20));
  expect(kept(data.get(BACKUP_KEY))).toBe(10);
  data.set(SAVE_KEY, data.get(SAVE_KEY)!.slice(0, 50));
  const cut = data.get(SAVE_KEY)!, next = new Vault(store), found = next.read(0);
  expect(found.kind).toBe('restored');
  expect(found.kind === 'restored' && found.state.run.money).toBe(10);
  expect(data.get(QUARANTINE_KEY)).toBe(cut);
  expect(next.write(rich(11))).toBe('ok');
  expect(kept(data.get(BACKUP_KEY))).toBe(10);
  data.delete(SAVE_KEY);
  expect(new Vault(store).read(0).kind).toBe('restored');
});
it('does not replace a newer save by an old backup, nor a corrupt one it could not set aside', () => {
  const newer = shelf({ [SAVE_KEY]: NEWER, [BACKUP_KEY]: text(3) });
  expect(new Vault(newer.store).read(0).kind).toBe('unreadable');
  const full = shelf({ [SAVE_KEY]: '{broken', [BACKUP_KEY]: text(3) });
  full.fill(0);
  expect(new Vault(full.store).read(0).kind).toBe('unreadable');
  expect(full.data.get(SAVE_KEY)).toBe('{broken');
});
it('reports a full storage, keeps the last good save, then recovers', () => {
  const { data, store, fill } = shelf(), v = new Vault(store);
  v.read(0); v.write(rich(10));
  fill(0);
  expect(v.write(rich(20))).toBe('failed');
  expect(kept(data.get(SAVE_KEY))).toBe(10);
  fill(Infinity);
  expect(v.write(rich(30))).toBe('ok');
});
it('saves without a backup when there is only room for one', () => {
  const { data, store, fill } = shelf(), v = new Vault(store);
  v.read(0); v.write(rich(10));
  fill(data.get(SAVE_KEY)!.length + 200);
  expect(v.write(rich(20))).toBe('ok');
  expect(kept(data.get(SAVE_KEY))).toBe(20);
});
it('survives a forbidden storage', () => {
  vi.stubGlobal('localStorage', undefined);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new DOMException('no', 'SecurityError'); } });
  expect(browserStore()).toBeNull();
  const v = new Vault(browserStore());
  expect(v.read(0)).toEqual({ kind: 'blocked' });
  expect(v.peek(0)).toBeNull();
  expect(v.write(rich(1))).toBe('failed');
  const deny = () => { throw new DOMException('no', 'SecurityError'); };
  expect(new Vault({ getItem: deny, setItem: deny, removeItem: deny }).read(0)).toEqual({ kind: 'blocked' });
});
it('recognises the last save of another tab', () => {
  const { store } = shelf(), a = new Vault(store), b = new Vault(store);
  a.read(0); a.write(rich(1));
  expect(b.shows(a.mark)).toBe(true);
  expect(a.shows(b.mark)).toBe(false);
});
it('peeks without writing anything', () => {
  const { data, store } = shelf({ [SAVE_KEY]: '{broken' });
  expect(new Vault(store).peek(0)).toBeNull();
  expect(data.size).toBe(1);
});
it('never credits the same time twice when the clock goes back and forth', () => {
  const start = 10_000_000, hour = 3_600_000;
  let mark = start, paid = 0;
  const step = (wall: number, dt: number) => { const c = creditTime(mark, wall, dt); paid += Math.max(dt, c.away); mark = c.mark; };
  step(start + 1000, 1);
  step(start - 2 * hour, 0.1);
  for (let i = 1; i <= 10; i++) step(start - 2 * hour + i * 100, 0.1);
  step(start + 2200, 0.1);
  expect(paid).toBeCloseTo(2.2, 1);
  expect(mark).toBeGreaterThanOrEqual(start + 2100);
  expect(creditTime(start, NaN, 0.1)).toEqual({ mark: start + 100, away: 0 });
});
it('credits a real absence once', () => {
  expect(creditTime(1000, 7_201_000, 0.25)).toEqual({ mark: 7_201_000, away: 7200 });
  expect(derive(newGame(0)).income).toBe(0);
});

it('starts a new game without overwriting the first edition or its backup',()=>{
  const old='{"version":1,"run":{},"stats":{}}';
  const {data,store}=shelf({'guichet1.save':old,'guichet1.save.backup':'old backup'});
  const v=new Vault(store);
  expect(v.read(0)).toEqual({kind:'absent'});
  expect(v.write(newGame(0))).toBe('ok');
  expect(data.get('guichet1.save')).toBe(old);
  expect(data.get('guichet1.save.backup')).toBe('old backup');
  expect(new Vault(store).read(0).kind).toBe('ok');
});
