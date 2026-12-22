/** Mutable engine state, the single rAF loop and every player action. Components read `tick` then the state. */
import { computed, effect, signal, untracked } from '@preact/signals';
import { checkAchievements } from './core/achievements';
import { ROOMS, ROOM_IDS, UPGRADES, UPGRADE_IDS } from './core/content';
import * as E from './core/engine';
import { euro } from './core/format';
import { browserStore, creditTime, Vault, type Damage } from './core/persist';
import { exportCode, importCode } from './core/save';
import type { ConstantId, DailyRecord, DecreeId, Derived, GameState, LawId, RoomId, Settings, UpgradeId } from './core/types';
import type { Audio1, SfxName, Tool } from './contracts';
import { detectLang, UI, type Lang } from './i18n/ui';
import { Seat } from './session';
import { CONTENT, createAudio, createBoard } from './ui/modules';
import { TUTORIAL_DONE, tutorialStep, type TutorialStep } from './ui/tutorial';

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
export const touch = () => { dirty = true; };

// ---------- interface signals ----------
export type PanelId = 'rooms' | 'rules' | 'reform' | 'daily' | 'file';
export type Modal =
  | { kind: 'offline'; report: E.OfflineReport }
  | { kind: 'form' }
  | { kind: 'chapter'; chapter: number | 'current'; left?: number }
  | { kind: 'constants' }
  | { kind: 'ending' };
export interface Toast { id: number; title: string; text?: string; stamp: boolean }

export const tool = signal<Tool>({ kind: 'stamp' });
export const panel = signal<PanelId | null>(null);
/** Tile whose sheet is open inside the "rooms" panel. */
export const inspected = signal<number | null>(null);
/** Numbers of the route being drawn, null when the finger is up. */
export const draft = signal<Derived | null>(null);
export const modals = signal<Modal[]>([]);
export const toasts = signal<Toast[]>([]);
export const step = signal<TutorialStep | null>(null);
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
export const money = (x: number) => euro(x, lang.value);
/** On a phone an open drawer hides the plan. */
const covered = computed(() => (!wide.value && panel.value !== null) || modals.value.length > 0);

// ---------- progressive disclosure ----------
export const seen = (key: string) => game().seen.includes(key);
export function markSeen(key: string) { if (!seen(key)) state.seen.push(key); }
function reveal() {
  const { run, stats } = state, s = state;
  const show = (key: string, when: boolean) => { if (when) markSeen(key); };
  const done = seen(TUTORIAL_DONE);
  show('show.sell', run.grid.filter(Boolean).length >= 2 && done);
  show('show.rules', done && stats.earned >= 25);
  show('show.daily', done && stats.earned >= 400);
  show('show.reform', done && stats.earned >= 150);
  const best = Math.max(run.earned, run.money);
  for (const id of ROOM_IDS) show(`room.${id}`, E.roomUnlocked(s, id) && (best >= ROOMS[id].cost * E.chapterOf(s).costMul * 0.3 || id === 'guichet'));
  for (const id of UPGRADE_IDS) show(`up.${id}`, UPGRADES[id].chapter <= s.chapter && best >= UPGRADES[id].cost * E.chapterOf(s).costMul * 0.5);
}

// ---------- feedback ----------
export function sfx(name: SfxName, intensity?: number) { audio?.play(name, intensity); }
export function buzz(ms: number) { if (state.settings.haptics) navigator.vibrate?.(ms); }
let toastId = 0;
export function toast(title: string, text?: string, stamp = false) {
  const id = ++toastId;
  toasts.value = [...toasts.value.slice(-1), { id, title, text, stamp }];
  setTimeout(() => { toasts.value = toasts.value.filter((x) => x.id !== id); }, stamp ? 4000 : 2200);
}
export const deny = () => { sfx('deny'); };
const pushModal = (m: Modal) => { modals.value = [...modals.value, m]; };
export function closeModal() {
  const [m] = modals.value;
  modals.value = modals.value.slice(1);
  if (m?.kind === 'ending') markSeen(`ending.${state.universe}`);
}

// ---------- navigation ----------
/** Element of the plan side that opened the phone drawer, which hides it: it gets the focus back. */
let opener: HTMLElement | null = null;
const remember = () => {
  const a = document.activeElement;
  if (!panel.peek()) opener = a instanceof HTMLElement && a.closest('.desk') ? a : null;
};
/** Where the focus goes when the phone drawer closes. */
export function afterDrawer(from: PanelId): HTMLElement | null {
  if (tool.peek().kind === 'place') return document.querySelector<HTMLElement>('.plan [tabindex="0"]');
  return opener?.isConnected ? opener : document.getElementById(`tab-${from}`);
}
export function openPanel(id: PanelId | null) {
  if (id) remember();
  panel.value = id;
  inspected.value = null;
  if (id) { markSeen(`open.${id}`); sfx('page'); }
  tick.value++;
}
export function setTool(next: Tool) { tool.value = next; if (!wide.value) panel.value = null; }
export function chooseRoom(id: RoomId) {
  if (state.run.money < E.roomCost(state, id) || !state.run.grid.some((_, i) => E.isFree(state, i))) return deny();
  setTool({ kind: 'place', room: id });
  sfx('page');
}

// ---------- purchases ----------
export interface Quote { count: number; cost: number }
/** How many levels the current cash can buy, priced by the engine itself on a scratch copy. */
function quote<K extends string>(key: 'levels' | 'upgrades', id: K, max: number, cost: (s: GameState) => number): Quote {
  const counts = { ...state.run[key] } as Record<string, number>;
  const scratch = { ...state, run: { ...state.run, [key]: counts } } as GameState;
  let count = 0, total = 0;
  while (counts[id] < max && count < 1000) {
    const c = cost(scratch);
    if (total + c > state.run.money) break;
    total += c; count++; counts[id]++;
  }
  return { count, cost: total };
}
export const quoteLevels = (id: RoomId) => quote('levels', id, Infinity, (s) => E.levelCost(s, id));
export const quoteUpgrades = (id: UpgradeId) => quote('upgrades', id, UPGRADES[id].max, (s) => E.upgradeCost(s, id));
function repeat(n: number, buy: () => boolean): boolean {
  let done = 0;
  while (done < n && buy()) done++;
  if (!done) { deny(); return false; }
  touch(); sfx('buy'); buzz(12); tick.value++;
  return true;
}
export const buyLevels = (id: RoomId, n = 1) => repeat(n, () => E.buyLevel(state, id));
export const buyUpgrades = (id: UpgradeId, n = 1) => repeat(n, () => E.buyUpgrade(state, id));
export const buyConstant = (id: ConstantId) => repeat(1, () => E.buyConstant(state, id));
export const buyLaw = (id: LawId) => repeat(1, () => E.buyLaw(state, id));

// ---------- plan ----------
/** The player takes the plan back in hand: the automatic rebuild stops. */
export const dropBlueprint = () => { state.run.blueprint = undefined; tick.value++; };
function place(tile: number, room: RoomId): boolean {
  if (!E.buyRoom(state, room, tile)) {
    toast(state.run.money < E.roomCost(state, room) ? t().toastPoor : t().toastBlocked);
    return false;
  }
  touch(); buzz(15);
  tool.value = { kind: ROOMS[room].passive ? 'stamp' : 'route' };
  tick.value++;
  return true;
}
export function sell(tile: number): boolean {
  if (!E.sellRoom(state, tile)) return false;
  state.run.blueprint = undefined;
  if (inspected.value === tile) inspected.value = null;
  touch(); buzz(15); tick.value++;
  return true;
}
function move(from: number, to: number): boolean {
  if (!E.moveRoom(state, from, to)) return false;
  state.run.blueprint = undefined;
  inspected.value = null;
  touch(); tick.value++;
  return true;
}
function redraw(tiles: number[]) { state.run.blueprint = undefined; E.setRoute(state, tiles); touch(); }
/** Keyboard: the last step of the route is taken back, down to an empty route. */
export function undoStep(): boolean {
  if (!state.run.route.length) return false;
  redraw(state.run.route.slice(0, -1));
  sfx('undo'); tick.value++;
  return true;
}
/** Keyboard and screen reader: the current tool applied to one tile. */
export const activate = (tile: number) => board?.activate(tile) ?? false;
export function route(tiles: number[], final: boolean) {
  if (final) {
    draft.value = null;
    // An abandoned drawing gives the same route back: nothing was decided, the rebuild goes on.
    if (tiles.length && tiles.join() !== state.run.route.join()) redraw(tiles);
    tick.value++;
  } else {
    draft.value = E.derive({ ...state, run: { ...state.run, route: E.cleanRoute(state, tiles) } });
  }
}
export function inspect(tile: number) {
  if (!state.run.grid[tile]) return;
  remember();
  panel.value = 'rooms';
  markSeen('open.rooms');
  inspected.value = tile;
  sfx('page');
}

export function attachBoard(canvas: HTMLCanvasElement): () => void {
  const b = createBoard(canvas, {
    state: game, derived: numbers, money, sfx,
    onStamp: () => { const v = E.tapStamp(state, numbers()); buzz(8); return v; },
    onPlace: place, onMove: move, onSell: sell, onRoute: route, onInspect: inspect,
    onInspector: () => {
      const v = E.catchInspector(state, numbers());
      toast(t().toastInspector(money(v)));
      buzz(30);
      return v;
    },
  });
  board = b;
  const stop = effect(() => { const next = tool.value; untracked(() => b.setTool(next)); });
  // Resizing under a finger that is drawing would shift the plan: wait for the release.
  let pending = false;
  const ro = new ResizeObserver(() => { if (draft.peek()) pending = true; else b.resize(); });
  ro.observe(canvas);
  const late = effect(() => { if (!draft.value && pending) { pending = false; untracked(() => b.resize()); } });
  b.resize();
  return () => { stop(); late(); ro.disconnect(); b.destroy(); board = null; };
}

// ---------- reform ----------
function bigBang() {
  pushModal({ kind: 'ending' }); pushModal({ kind: 'constants' }); pushModal({ kind: 'chapter', chapter: 'current' });
}
export function openForm() {
  if (!E.canReform(state)) return deny();
  E.rollOffer(state);
  pushModal({ kind: 'form' });
}
export function reform(decrees: DecreeId[] | null, promote: boolean): boolean {
  const kind = E.reform(state, decrees, promote);
  if (!kind) return false;
  inspected.value = null; panel.value = null; draft.value = null;
  touch();
  audio?.setChapter(state.chapter);
  sfx(kind);
  tool.value = state.run.blueprint ? { kind: 'stamp' } : { kind: 'place', room: 'guichet' };
  closeModal();
  board?.resize();
  if (kind === 'reform') board?.celebrate(t().approved);
  if (kind === 'promotion') { board?.celebrate(t().promotion); pushModal({ kind: 'chapter', chapter: state.chapter, left: state.chapter - 1 }); }
  if (kind === 'bigbang') { board?.celebrate(t().universe(state.universe)); bigBang(); }
  persist();
  tick.value++;
  return true;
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
  modals.value = []; draft.value = null; panel.value = null;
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
  inspected.value = null; draft.value = null; modals.value = []; tool.value = { kind: 'stamp' };
  applySettings();
  audio?.setChapter(state.chapter);
  board?.resize();
  reveal();
  guide(true);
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

// ---------- tutorial ----------
/** Follows the tutorial and hands the right tool to the player once per step. */
function guide(force = false) {
  if (draft.peek()) return; // never move the plan under a drawing finger
  const next = tutorialStep(state);
  if (next === step.value && !force) return;
  step.value = next;
  if (!next || panel.value) return;
  if (next === 'place' || next === 'second') tool.value = { kind: 'place', room: 'guichet' };
  if (next === 'route' || next === 'retrace') tool.value = { kind: 'route' };
  if (next === 'money' || next === 'stamp') tool.value = { kind: 'stamp' };
}
export function endTutorial() {
  markSeen(step.value === 'order' || step.value === 'reform' ? `tuto.${step.value}` : TUTORIAL_DONE);
  step.value = null; tick.value++;
}

// ---------- loop ----------
const AWAY_S = 60;
const nextInspector = () => 90 + Math.random() * 90;
const timers = { ui: 0, award: 0, adjoint: 0, plan: 0, save: 0, inspector: nextInspector() };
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
function every(name: Exclude<keyof typeof timers, 'inspector'>, period: number, dt: number): boolean {
  timers[name] += dt;
  if (timers[name] < period) return false;
  timers[name] = 0;
  return true;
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
    // A short trip to another app is credited too, without zeal, so nothing is lost under a minute.
    if (away - dt > 1) E.advance(state, numbers(), away - dt, true);
    state.lastSeen = mark;
  }

  if (every('adjoint', 0.5, dt) && E.adjointStep(state)) touch();
  if (every('plan', 1, dt) && state.run.blueprint) {
    const stops = state.run.route.length, built = E.applyBlueprint(state);
    // The route can grow without a new room, when a longer one becomes legal.
    if (built || state.run.route.length !== stops) touch();
    if (built) sfx('place', 0.4);
  }
  if (every('award', 1, dt)) {
    const fresh = checkAchievements(state, numbers());
    if (fresh.length) {
      touch(); sfx('achievement');
      toast(t().toastAward(fresh.length), content().achievements[fresh[0]]?.name ?? fresh[0], true);
    }
  }
  if (every('save', 10, dt)) persist();
  if (!covered.peek()) {
    if (seen(TUTORIAL_DONE) && numbers().valid && (timers.inspector -= dt) <= 0) { timers.inspector = nextInspector(); board?.spawnInspector(); }
    board?.frame(dt, now);
  }
  if (!modals.peek().length) for (const paint of painters) paint(dt, now);
  if (every('ui', 0.1, dt)) { reveal(); guide(); day.value = localDay(); tick.value++; }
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
    if (e.key !== 'Escape' || modals.peek().length) return;
    if (panel.peek() && !wide.peek()) { openPanel(null); sfx('page', 0.4); }
    else if (tool.peek().kind === 'place') setTool({ kind: 'stamp' });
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
  touch, openPanel, setTool, chooseRoom, place, sell, move, route, inspect, buyLevels, buyUpgrades, buyLaw, buyConstant,
  openForm, reform, setSetting, activate, undoStep, takeOver, persist, exportSave, importSave, resetSave, endTutorial,
  stamp: () => E.tapStamp(state, numbers()), spawnInspector: () => board?.spawnInspector(),
};
declare global { interface Window { __g1: { readonly state: GameState; readonly derived: Derived; actions: typeof actions } } }
window.__g1 = { get state() { return state; }, get derived() { return numbers(); }, actions };
