/** Mutable engine state, the single rAF loop and every player action. Components read `tick` then the state. */
import { computed, effect, signal, untracked } from '@preact/signals';
import { checkAchievements } from './core/achievements';
import * as E from './core/engine';
import { duration, euro } from './core/format';
import { browserStore, creditTime, Vault, type Damage } from './core/persist';
import { exportCode, importCode } from './core/save';
import type { ConstantId, DailyRecord, DecreeId, Derived, GameState, LawId, ProjectId, RoomId, Settings } from './core/types';
import type { Audio1, DailyPuzzle, SfxName } from './contracts';
import { detectLang, UI, type Lang } from './i18n/ui';
import { Seat } from './session';
import { shotOf, type Share, type Shot } from './render/poster';
import { CONTENT, createAudio, createBoard, reconcileDaily } from './ui/modules';

// ---------- state ----------
/** Interface refresh, ten times a second at most. */
export const tick = signal(0);
let state: GameState = E.newGame(Date.now());
let derived: Derived = E.derive(state);
let dirty = true;
let board: ReturnType<typeof createBoard> | null = null;
let audio: Audio1 | null = null;

/** Reading the state subscribes the component to the interface refresh: signals skip every other re-render. */
export const game = () => { tick.value; return state; };
export function numbers(): Derived {
  tick.value;
  if (dirty) { derived = E.derive(state); dirty = false; }
  return derived;
}
/** Tells the loop that the structure changed (rooms, route, levels, laws...). */
export const touch = () => { dirty = true; version++; };
/** Grows with every structural change, never with money: what a gain depends on. */
let version = 0;
export const structure = () => version;

// ---------- interface signals ----------
export type PanelId = 'reform' | 'daily' | 'file';
export type Modal =
  | { kind: 'offline'; report: E.OfflineReport }
  | { kind: 'form' }
  | { kind: 'laws' }
  | { kind: 'chapter'; chapter: number | 'current'; left?: number; shot?: Shot }
  | { kind: 'constants' }
  | { kind: 'ending'; shot?: Shot };
export interface Toast { id: number; title: string; text?: string; stamp: boolean }

export const panel = signal<PanelId | null>(null);
/** Numbers of the route being drawn, null when the finger is up. */
export const draft = signal<Derived | null>(null);
export const modals = signal<Modal[]>([]);
export const toasts = signal<Toast[]>([]);
/** Picture about to be shared: its preview lies on top of everything else. */
export const sharing = signal<Share | null>(null);
export const saveFailed = signal(false);
/** Only the 'open' tab plays and writes. */
export type Mode = 'opening' | 'open' | 'elsewhere' | 'unreadable';
export const mode = signal<Mode>('opening');
export const damage = signal<{ raw: string; reason: Damage } | null>(null);
/** The previous save took over from a damaged one: said until acknowledged. */
export const restored = signal(false);
/** Local date, so that the daily memo changes at midnight. */
export const day = signal('');
export const lang = signal<Lang>('fr');
export const wide = signal(false);
export const calm = signal(false);
export const t = () => UI[lang.value];
export const content = () => CONTENT[lang.value];
/** « 1 € », never « 1,0 € »; the three digits of larger amounts stay. */
export const money = (x: number) => (Math.abs(x) < 999.5 ? euro(x, lang.value).replace(/[.,]0(?!\d)/, '') : euro(x, lang.value));
/** Same for fictional time: « 4 heures », never « 4,0 heures ». */
export const span = (min: number) => duration(min, lang.value).replace(/[.,]0(?= )/, '').replace(/^2 (\p{L}+[^s])$/u, '2 $1s').replace(/^1 (?:(centur)ies|(\w+)s)$/, (_, y, s) => `1 ${y ? `${y}y` : s}`);
/** On a phone an open drawer hides the plan. */
const covered = computed(() => (!wide.value && panel.value !== null) || modals.value.length > 0 || sharing.value !== null);

// ---------- progressive disclosure ----------
export const seen = (key: string) => game().seen.includes(key);
export function markSeen(key: string) { if (!seen(key)) state.seen.push(key); }
/** The latest novelty: one at a time, said in one sentence. */
export const news = signal<{ id: string; text: string } | null>(null);
/** Novelties that can be bought speak first when several come at once. */
const inList = (id: string) => id === 'agents' || id.startsWith('room.') || id.startsWith('project.');
const SLIP_S = 9;
/** Time to read a sentence before the next novelty may speak. */
const READ_S = 6;
function announce(id: string, text: string | undefined) {
  if (!text) return;
  news.value = { id, text }; timers.slip = 0;
  sfx('stamp', 0.45); buzz(12);
}
/** The only project on the table: the cheapest. */
export const projectNow = (): ProjectId | undefined => E.visibleProjects(game()).sort((a, b) => E.projectCost(state, a) - E.projectCost(state, b))[0];
/** A service just discovered waits in the slot of novelties; once opened, it takes its place at the end of the others. */
export const arrival = signal<RoomId | null>(null);
function reveal() {
  const now = news.peek();
  if (now && timers.slip < READ_S) return;
  const fresh = E.reveal(state);
  if (fresh.length) touch();
  const room = fresh.find((id) => id.startsWith('room.'));
  if (room) arrival.value = room.slice(5) as RoomId;
  if (fresh.length) {
    // Several at once: the one that can be bought does the talking.
    const id = fresh.find(inList) ?? fresh[0];
    // The clerk says the quote himself, from his counter.
    announce(id, id === 'guichet2' ? content().reveals[id]?.replace(/^[«“][^»”]*[»”]\s*/, '') : content().reveals[id]);
    if (id === 'guichet2') board?.say(t().wrongCounter);
    if (id === 'inspector') timers.inspector = 1.5;
  }
  // The joke of a project is told once in a career.
  const desk = projectNow();
  if (!desk || fresh.length || seen(`project.${desk}`)) return;
  markSeen(`project.${desk}`);
  announce(`project.${desk}`, content().projects[desk].flavor);
}

// ---------- feedback ----------
export function sfx(name: SfxName, intensity?: number) { audio?.play(name, intensity); }
export function buzz(ms: number) { if (state.settings.haptics) navigator.vibrate?.(ms); }
let toastId = 0;
export function toast(title: string, text?: string, stamp = false) {
  const id = ++toastId;
  toasts.value = [...toasts.value.slice(-1), { id, title, text, stamp }];
  setTimeout(() => { toasts.value = toasts.value.filter((x) => x.id !== id); }, stamp ? 4000 : Math.min(4800, Math.max(2200, title.length * 62)));
}
/** What was said about the plan is no longer needed over an open form. */
const dropNotes = () => { toasts.value = toasts.value.filter((x) => x.stamp); };
export const deny = () => { sfx('deny'); };
const pushModal = (m: Modal) => { modals.value = [...modals.value, m]; };
export function closeModal() {
  const [m] = modals.value;
  modals.value = modals.value.slice(1);
  if (m?.kind === 'ending') markSeen(`ending.${state.universe}`);
}

// ---------- navigation ----------
/** What opened the drawer gets the focus back. */
let opener: HTMLElement | null = null;
export const afterDrawer = (): HTMLElement | null => (opener?.isConnected ? opener : document.querySelector<HTMLElement>('.press'));
export function openPanel(id: PanelId | null) {
  const a = document.activeElement;
  if (id && !panel.peek()) opener = a instanceof HTMLElement ? a : null;
  panel.value = id;
  dropNotes();
  if (id) { markSeen(`open.${id}`); sfx('page'); }
  tick.value++;
}
// ---------- purchases ----------
export type Item = { kind: 'agent' } | { kind: 'service'; id: RoomId } | { kind: 'project'; id: ProjectId };
/** How many at a time, once the first reform is behind. */
export type Bulk = 1 | 10 | 100 | 'max';
export const bulk = signal<Bulk>(1);
export interface Quote { count: number; cost: number }
const priceOf = (x: Item, n: number) => (x.kind === 'agent' ? E.agentCost(state, n) : x.kind === 'service' ? E.serviceCost(state, x.id, n) : E.projectCost(state, x.id));
/** What the button sells right now. « Max » falls back on one when nothing is affordable. */
export function quote(x: Item): Quote {
  // A novelty is discovered one at a time, whatever the quantity chosen for the rest.
  const n = x.kind === 'project' || (x.kind === 'service' && x.id === arrival.value) ? 1 : bulk.value;
  if (n !== 'max') {
    const have = x.kind === 'agent' ? state.run.agents : x.kind === 'service' ? state.run.levels[x.id] : 0, count = Math.max(1, Math.min(n, E.MAX_LEVEL - have));
    return { count, cost: priceOf(x, count) };
  }
  const can = (k: number) => priceOf(x, k) <= state.run.money;
  let low = 1, high = 2;
  while (can(high)) { low = high; high *= 2; }
  while (high - low > 1) { const mid = (low + high) >> 1; if (can(mid)) low = mid; else high = mid; }
  return { count: low, cost: priceOf(x, low) };
}
export function buy(x: Item): boolean {
  const { count } = quote(x), size = state.run.grid.filter(Boolean).length;
  const done = x.kind === 'agent' ? E.buyAgent(state, count) : x.kind === 'service' ? E.buyService(state, x.id, count) : E.buyProject(state, x.id);
  if (!done) { deny(); return false; }
  touch(); sfx('buy'); buzz(12);
  if (x.kind !== 'project' && state.run.grid.filter(Boolean).length === size) board?.bump(x.kind === 'agent' ? 'guichet' : x.id);
  // With the pen in hand, a new office waits to be joined up.
  if (x.kind === 'service' && state.run.manual && state.run.grid.filter(Boolean).length > size) toast(t().pen.join(content().rooms[x.id].name));
  // Bought: it needs no more introduction.
  const id = x.kind === 'agent' ? 'agents' : x.kind === 'service' ? `room.${x.id}` : `project.${x.id}`;
  if (news.peek()?.id === id) news.value = null;
  if (x.kind === 'service' && arrival.peek() === x.id) arrival.value = null;
  tick.value++;
  return true;
}
function repeat(n: number, buy: () => boolean): boolean {
  let done = 0;
  while (done < n && buy()) done++;
  if (!done) { deny(); return false; }
  touch(); sfx('buy'); buzz(12); tick.value++;
  return true;
}
export const buyConstant = (id: ConstantId) => repeat(1, () => E.buyConstant(state, id));
export const buyLaw = (id: LawId) => repeat(1, () => E.buyLaw(state, id));

// ---------- plan ----------
/** One stroke of the stamp, from the big button, the space bar or the plan itself. */
export const stamp = () => { board?.stamp(); tick.value++; };
/** The pen changes hands: the player's, or back to the clerks. */
export function takePen(on: boolean) {
  if (!E.setManual(state, on)) return deny();
  draft.value = null; touch(); sfx(on ? 'page' : 'step');
  if (news.peek()?.id === 'pen') news.value = null;
  dropNotes();
  if (on) toast(t().pen.how);
  tick.value++;
}
function redraw(tiles: number[]) { E.setRoute(state, tiles); touch(); }
/** Keyboard: the last step of the route is taken back, down to an empty route. */
export function undoStep(): boolean {
  if (!state.run.route.length) return false;
  redraw(state.run.route.slice(0, -1));
  sfx('undo'); tick.value++;
  return true;
}
/** Keyboard and screen reader: one more step. */
export const activate = (tile: number) => board?.activate(tile) ?? false;
export function route(tiles: number[], final: boolean) {
  if (final) {
    draft.value = null;
    if (tiles.length && tiles.join() !== state.run.route.join()) redraw(tiles);
    tick.value++;
  } else {
    if (!draft.peek()) dropNotes();
    draft.value = E.derive({ ...state, run: { ...state.run, route: E.cleanRoute(state, tiles) } });
  }
}
export function attachBoard(canvas: HTMLCanvasElement): () => void {
  const b = createBoard(canvas, {
    state: game, derived: numbers, money, sfx,
    onStamp: () => { const v = E.tapStamp(state, numbers()); buzz(8); return v; },
    onRoute: route,
    accepts: (tiles, tile) => E.cleanRoute(state, [...tiles, tile]).length > tiles.length,
    onInspector: () => {
      const v = E.catchInspector(state, numbers());
      buzz(30); dropNotes(); toast(t().caught(money(v)));
      return v;
    },
    onEscape: () => toast(t().escaped),
  });
  board = b;
  // Resizing under a finger that is drawing would shift the plan: wait for the release.
  let pending = false;
  const fit = () => {
    b.resize();
    // Resizing wipes the canvas: under a form the loop would leave it black.
    if (covered.peek()) b.frame(0, performance.now());
  };
  const ro = new ResizeObserver(() => { if (draft.peek()) pending = true; else fit(); });
  ro.observe(canvas);
  const late = effect(() => { if (!draft.value && pending) { pending = false; untracked(fit); } });
  b.resize();
  return () => { late(); ro.disconnect(); b.destroy(); board = null; };
}

// ---------- sharing ----------
/** The plan as it stands, for a picture. */
export const shot = (): Shot => shotOf(state, numbers());
export function share(next: Share | null) { sharing.value = next; if (next) sfx('page'); }

// ---------- reform ----------
function bigBang(last?: Shot) {
  pushModal({ kind: 'ending', shot: last }); pushModal({ kind: 'constants' }); pushModal({ kind: 'chapter', chapter: 'current' });
}
export function openForm() {
  if (!E.canReform(state)) return deny();
  E.rollOffer(state);
  pushModal({ kind: 'form' });
}
export function reform(decrees: DecreeId[] | null, promote: boolean): boolean {
  const last = shot(), kind = E.reform(state, decrees, promote);
  if (!kind) return false;
  panel.value = null; draft.value = null; news.value = null; arrival.value = null; bulk.value = 1;
  touch();
  audio?.setChapter(state.chapter);
  sfx(kind);
  closeModal();
  board?.resize();
  // One stamp at a time: the awards wait for the big one to fade.
  timers.award = -5;
  if (kind === 'reform') board?.celebrate(t().approved);
  if (kind === 'promotion') { board?.celebrate(t().promotion); pushModal({ kind: 'chapter', chapter: state.chapter, left: state.chapter - 1, shot: last }); }
  if (kind === 'bigbang') { board?.celebrate(t().universe(state.universe)); bigBang(last); }
  if (kind !== 'bigbang' && affordableLaw()) pushModal({ kind: 'laws' });
  persist();
  tick.value++;
  return true;
}

/** A law to choose, and the Cerfa to pay for it. */
export const affordableLaw = () => E.visibleLaws(game()).some((id) => E.lawCost(state, id) <= state.cerfa);

/** The rules may have changed since the memo was returned: the saved drawing is judged again, then ranked once the Minister is known. */
export function settleDaily(p: DailyPuzzle, minister?: number) {
  if (reconcileDaily(p, state.daily, minister)) { persist(); tick.value++; }
}
/** Keeps the best daily score. Returns true when the record improved. */
export function recordDaily(r: DailyRecord): boolean {
  const old = state.daily.find((x) => x.date === r.date);
  if (old && old.best >= r.best && old.medal >= r.medal) return false;
  state.daily = [...state.daily.filter((x) => x.date !== r.date), { ...r, medal: Math.max(r.medal, old?.medal ?? 0) }];
  return true;
}

// ---------- settings and save ----------
export function applySettings() {
  const { settings } = state, root = document.documentElement;
  lang.value = settings.lang;
  calm.value = settings.reducedMotion;
  root.lang = settings.lang;
  root.dataset.theme = settings.dark ? 'dark' : 'light';
  root.dataset.motion = settings.reducedMotion ? 'reduced' : 'full';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', settings.dark ? '#15181F' : '#F3EAD3');
  audio?.setVolumes(settings.sound, settings.music);
}
export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  state.settings[key] = value;
  applySettings();
  tick.value++;
}
const vault = new Vault(browserStore());
const seat = new Seat(() => { persist(); return vault.mark; }, () => {
  mode.value = 'elsewhere';
  modals.value = []; sharing.value = null; draft.value = null; panel.value = null;
  hush();
});
/** Returns whether the game is really on the disk. */
export function persist(): boolean {
  if (mode.peek() !== 'open') return false;
  const done = vault.write(state);
  if (done === 'lost') { seat.drop(); return false; }
  saveFailed.value = done === 'failed';
  return done === 'ok';
}
export const exportSave = () => { persist(); return exportCode(state); };
function install(next: GameState) {
  state = next;
  touch();
  draft.value = null; modals.value = []; sharing.value = null; news.value = null; arrival.value = null; bulk.value = 1;
  applySettings();
  audio?.setChapter(state.chapter);
  board?.resize();
}
function adopt(next: GameState): boolean {
  install(next);
  const done = persist();
  tick.value++;
  return done;
}
/** 'unsaved': the game is on screen, but this device keeps nothing. */
export function importSave(code: string): 'bad' | 'saved' | 'unsaved' {
  const next = importCode(code, Date.now());
  return !next ? 'bad' : adopt(next) ? 'saved' : 'unsaved';
}
export function resetSave() {
  const fresh = E.newGame(Date.now(), state.settings.lang);
  fresh.settings = { ...state.settings };
  adopt(fresh);
  openPanel(null);
}

// ---------- loop ----------
const AWAY_S = 60;
const nextInspector = () => 90 + Math.random() * 90;
const timers = { ui: 0, award: 0, adjoint: 0, save: 0, slip: 0, inspector: nextInspector() };
let lastFrame = 0;
const painters = new Set<(dt: number, now: number) => void>();
/** Another plan drawn by the same loop. It rests under a modal, like the main one. */
export function onFrame(paint: (dt: number, now: number) => void): () => void {
  painters.add(paint);
  return () => { painters.delete(paint); };
}
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

/** Short absences are left to the loop, which credits them without a report. */
function comeBack() {
  if (Date.now() - state.lastSeen < AWAY_S * 1000) return;
  const report = E.applyOffline(state, Date.now());
  if (report && (report.money > 0 || report.minutes > 0)) pushModal({ kind: 'offline', report });
}
function every(name: Exclude<keyof typeof timers, 'inspector' | 'slip'>, period: number, dt: number): boolean {
  timers[name] += dt;
  if (timers[name] < period) return false;
  timers[name] = 0;
  return true;
}
/** His first two visits come with instructions. */
function inspector() {
  const nth = !seen('insp.1') ? 1 : !seen('insp.2') ? 2 : 0;
  if (board?.spawnInspector(nth ? t().touchHim : undefined) && nth) markSeen(`insp.${nth}`);
}
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.25, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  if (mode.peek() !== 'open') return;
  const { mark, away } = creditTime(state.lastSeen, Date.now(), dt);
  if (away >= AWAY_S) comeBack();
  else {
    E.advance(state, numbers(), dt);
    // A short trip to another app is credited too, so nothing is lost under a minute.
    if (away - dt > 1) E.advance(state, numbers(), away - dt, true);
    state.lastSeen = mark;
  }

  if (every('adjoint', 0.5, dt) && E.adjointStep(state)) touch();
  if (every('award', 1, dt)) {
    const fresh = checkAchievements(state, numbers());
    if (fresh.length) {
      touch();
      // The first ones come too early to interrupt anybody.
      if (seen('projects')) { sfx('achievement'); toast(t().toastAward(fresh.length), content().achievements[fresh[0]]?.name ?? fresh[0], true); }
    }
  }
  if (every('save', 10, dt)) persist();
  if (!covered.peek()) {
    if (seen('inspector') && !state.run.manual && (timers.inspector -= dt) <= 0) { timers.inspector = nextInspector(); inspector(); }
    board?.frame(dt, now);
    if (news.peek() && (timers.slip += dt) > SLIP_S) news.value = null;
  }
  if (!modals.peek().length && !sharing.peek()) for (const paint of painters) paint(dt, now);
  if (every('ui', 0.1, dt)) { if (!covered.peek()) reveal(); day.value = localDay(); tick.value++; }
}

function firstGame(now: number): GameState {
  const s = E.newGame(now, detectLang());
  s.settings.dark = matchMedia('(prefers-color-scheme: dark)').matches;
  s.settings.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return s;
}
/** Reads the save again and plays it. Only called by the tab that holds the seat. */
export function openFile(): void {
  const now = Date.now(), found = vault.read(now);
  if (found.kind === 'unreadable') { damage.value = found; mode.value = 'unreadable'; hush(); return; }
  restored.value = found.kind === 'restored';
  play('state' in found ? found.state : firstGame(now));
}
function play(next: GameState) {
  damage.value = null; panel.value = null; mode.value = 'open';
  install(next);
  comeBack();
  if (state.ended && !seen(`ending.${state.universe}`)) bigBang();
  hush();
  // Writing at once marks the save as ours and tells at the first second if this device keeps nothing.
  persist();
  tick.value++;
}
/** The unreadable original stays in quarantine. */
export function restart(): void { play(firstGame(Date.now())); }
let taking = false;
export async function takeOver(): Promise<void> {
  if (taking) return;
  taking = true;
  try {
    const mark = await seat.take();
    // The other tab's last words may still be on their way to this one.
    for (let i = 0; mark && i < 20 && !vault.shows(mark); i++) await new Promise((r) => setTimeout(r, 50));
    openFile();
  } finally { taking = false; }
}
/** Silence when nobody looks, and in the tab that does not play. */
const hush = () => { audio?.setHidden(document.hidden || mode.peek() !== 'open'); };

export async function start(): Promise<void> {
  // The waiting card already speaks the player's language. Nothing is written before the seat is ours.
  const now = Date.now();
  state = vault.peek(now) ?? firstGame(now);
  touch(); day.value = localDay();
  const mq = matchMedia('(min-width: 900px)');
  const onWide = () => { wide.value = mq.matches; };
  mq.addEventListener('change', onWide); onWide();
  applySettings();

  const unlock = () => {
    if (!audio) { audio = createAudio(); audio.setVolumes(state.settings.sound, state.settings.music); audio.setChapter(state.chapter); hush(); }
    audio.unlock();
  };
  addEventListener('pointerdown', unlock, { capture: true });
  addEventListener('keydown', unlock, { capture: true });
  addEventListener('keydown', (e) => {
    if (modals.peek().length || sharing.peek() || mode.peek() !== 'open') return;
    if (e.key === 'Escape' && panel.peek()) { openPanel(null); sfx('page', 0.4); }
    // The space bar is the stamp wherever the focus is, except where it already means something. Holding it down does nothing more.
    if (e.key !== ' ' || (panel.peek() && !wide.peek()) || (e.target as HTMLElement).closest?.('input, textarea, select, summary, button:not(.press)')) return;
    e.preventDefault();
    if (!e.repeat) stamp();
  });
  addEventListener('pagehide', () => { persist(); audio?.setHidden(true); });
  // Back from the browser's page cache: writing compares first, so a tab overtaken meanwhile steps back.
  addEventListener('pageshow', (e) => { hush(); if (e.persisted) persist(); });
  document.addEventListener('visibilitychange', () => { hush(); if (document.hidden) persist(); });
  void navigator.storage?.persist?.().catch(() => false);

  if (await seat.hold()) openFile(); else mode.value = 'elsewhere';
  lastFrame = performance.now();
  requestAnimationFrame(frame);
}

const actions = {
  touch, openPanel, route, buy, buyLaw, buyConstant, takePen, stamp, openForm, reform, setSetting, activate, undoStep,
  takeOver, persist, exportSave, importSave, resetSave, spawnInspector: inspector, share, shot,
};
declare global { interface Window { __g1: { readonly state: GameState; readonly derived: Derived; actions: typeof actions } } }
window.__g1 = { get state() { return state; }, get derived() { return numbers(); }, actions };
