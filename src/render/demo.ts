/** Stand-alone page for the animated plan: ?chapter=3&dark=1&tool=route&flow=400&steps=12&still=1&lang=en */
import '@fontsource/archivo-narrow/500.css';
import '@fontsource/archivo-narrow/600.css';
import '@fontsource/archivo-narrow/700.css';
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';
import type { Tool } from '../contracts';
import { CHAPTERS, ROOMS } from '../core/content';
import { advance, buyRoom, catchInspector, derive, moveRoom, newGame, newRun, sellRoom, setRoute, tapStamp } from '../core/engine';
import { euro } from '../core/format';
import type { RoomId } from '../core/types';
import { createBoard } from './board';

const qs = new URLSearchParams(location.search), num = (k: string, d: number) => Number(qs.get(k) ?? d);
const chapter = Math.max(0, Math.min(6, num('chapter', 0))), lang = qs.get('lang') === 'en' ? 'en' : 'fr';
const s = newGame(Date.now(), lang);
s.chapter = chapter; s.run = newRun(chapter, s.laws);
s.settings.dark = qs.get('dark') === '1'; s.settings.reducedMotion = qs.get('still') === '1';
document.documentElement.classList.toggle('dark', s.settings.dark);

const ch = CHAPTERS[chapter], free = Array.from({ length: 5 * ch.rows }, (_, i) => i).filter((i) => !ch.blocked.includes(i));
const wish: RoomId[] = ['guichet', 'photocopieuse', 'attente', 'identite', 'guichet', 'a38', 'cafe', 'archives', 'plante', 'reclamations', 'tube', 'commission', 'ferme', 'derogation', 'temps', 'guichet', 'identite', 'archives'];
const kinds = qs.get('all') ? wish : wish.filter((r) => ROOMS[r].chapter <= chapter), skip = new Set([1, 9, 12, 15, 23, 27]);
if (chapter === 0 && !qs.get('all')) kinds.push('guichet', 'attente', 'photocopieuse');
const lots = [...free.filter((i) => !skip.has(i)), ...free.filter((i) => skip.has(i))];
const order = [3, 0, 7, 4, 9, 1, 11, 6, 2, 13, 8, 5, 10, 12, 14, 15, 16, 17];
kinds.forEach((room, i) => { const at = lots[order[i % order.length] % lots.length]; const spot = s.run.grid[at] ? lots.find((x) => !s.run.grid[x]) : at; if (spot !== undefined && !s.run.grid[spot]) s.run.grid[spot] = { room }; });
s.run.upgrades.reglement = Math.max(0, num('max', 14) - 5); s.run.upgrades.affluence = num('aff', 12); s.run.upgrades.cadence = num('cad', 14); s.run.upgrades.patience = num('patience', chapter > 2 ? 34 : 24); s.run.upgrades.couloir = 3;
s.run.money = 1e12; s.stats.visitors = 231;
const stops = s.run.grid.map((t, i) => (t && !ROOMS[t.room].passive ? i : -1)).filter((i) => i >= 0), route: number[] = [], want = num('steps', 12);
if (stops.length > 1) for (let i = 0, k = 0; route.length < want && i < 200; i++) { k = (k + 5 + (i % 3)) % stops.length; if (route[route.length - 1] !== stops[k]) route.push(stops[k]); }
setRoute(s, route);

const flow = num('flow', 0);
const calc = () => { const r = derive(s); if (flow && r.valid) r.flow = flow; return r; };
let d = calc();
const log: { calls: string[]; sfx: string[] } = { calls: [], sfx: [] };
const redo = () => { d = calc(); };
const board = createBoard(document.getElementById('board') as HTMLCanvasElement, {
  state: () => s, derived: () => d,
  onStamp(tile) { log.calls.push(`stamp ${tile}`); return tapStamp(s, d); },
  onPlace(tile, room) { const ok = buyRoom(s, room, tile); log.calls.push(`place ${tile} ${room} ${ok}`); redo(); return ok; },
  onMove(a, b) { const ok = moveRoom(s, a, b); log.calls.push(`move ${a} ${b} ${ok}`); redo(); return ok; },
  onSell(tile) { const ok = sellRoom(s, tile); log.calls.push(`sell ${tile} ${ok}`); redo(); return ok; },
  onRoute(r, final) { log.calls.push(`route ${final ? 'final' : 'draft'} ${r.join(',')}`); if (final) { setRoute(s, r); redo(); } },
  onInspector() { log.calls.push('inspector'); return catchInspector(s, d); },
  onInspect(tile) { log.calls.push(`inspect ${tile}`); },
  sfx(name) { log.sfx.push(name); if (log.sfx.length > 400) log.sfx.shift(); },
  money: (x) => euro(x, lang),
});
if (qs.get('tool') === 'route') board.setTool({ kind: 'route' });
if (qs.get('tool') === 'sell') board.setTool({ kind: 'sell' });
if (qs.get('tool')?.startsWith('place')) board.setTool({ kind: 'place', room: (qs.get('tool')!.split(':')[1] as RoomId) ?? 'guichet' });
const ro = new ResizeObserver(() => board.resize());
ro.observe(document.getElementById('wrap')!);
let last = performance.now(), on = true;
const gaps: number[] = [];
const loop = (now: number) => {
  if (!on) return;
  const dt = (now - last) / 1000; last = now; gaps.push(dt * 1000); if (gaps.length > 600) gaps.shift();
  advance(s, d, Math.min(dt, 0.25)); board.frame(dt, now); requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
Object.assign(window, { demo: { s, board, log, gaps, setTool: (t: Tool) => board.setTool(t), redo, stop: () => { on = false; }, d: () => d } });
