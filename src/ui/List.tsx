/** Everything that can be ordered, one button per thing. */
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { bulk, buy, content, deny, game, lang, money, news, numbers, openForm, quote, seen, structure, t, type Bulk, type Item } from '../app';
import { PROJECTS } from '../core/content';
import { canPromote, canReform, cerfaGain, derive, gainOf, reformMin, visibleProjects, visibleServices } from '../core/engine';
import { num } from '../core/format';
import type { ProjectId, RoomId } from '../core/types';
import { cerfaRise } from './panels/Reform';
import { RoomIcon } from './RoomIcon';

/** Never more offices than this at once: the others are folded. */
const SHOWN = 5;
const BULKS: Bulk[] = [1, 10, 'max'];

// ---------- what a purchase brings ----------
let stamp = '';
const known = new Map<string, { value: number; income: number }>();
/** Measured by the engine, once per change of the building. */
function gain(x: Item, n: number): { value: number; income: number } {
  const now = `${structure()}`, key = `${x.kind === 'agent' ? x.kind : x.id}|${n}`;
  if (now !== stamp) { stamp = now; known.clear(); }
  let g = known.get(key);
  if (!g) {
    const s = game(), m = gainOf(s, x.kind === 'project' ? x : { ...x, n });
    known.set(key, g = { value: m.valuePerVisitor, income: m.income });
  }
  return g;
}
function brings(x: Item, n: number): string {
  const s = game(), ui = t(), all = content();
  if (x.kind === 'agent') {
    const more = derive({ ...s, run: { ...s.run, agents: s.run.agents + n } }).flow - numbers().flow;
    return ui.moreVisitors(num(more, lang.value), more);
  }
  const { value } = gain(x, n);
  if (x.kind === 'project') return all.projects[x.id].effect;
  return value > 0.04 ? ui.moreMoney(money(value)) : all.rooms[x.id].effect;
}

// ---------- order ----------
const worth = (id: RoomId) => { const x = { kind: 'service', id } as const; return gain(x, 1).income / quote(x).cost; };
let folded = { at: '', ids: [] as RoomId[] };
/** Not yet opened, then the best deals. Decided again at each purchase only, so that nothing moves under the finger. */
function choice(all: RoomId[]): RoomId[] {
  if (all.length <= SHOWN) return all;
  const at = `${structure()}|${all.length}`;
  if (at !== folded.at) {
    const { levels } = game().run, rank = new Map(all.map((id) => [id, levels[id] ? worth(id) : Infinity]));
    folded = { at, ids: [...all].sort((a, b) => rank.get(b)! - rank.get(a)!).slice(0, SHOWN) };
  }
  return all.filter((id) => folded.ids.includes(id));
}
const nearReform = () => { const s = game(); return seen('reform') && (canReform(s) || s.run.earned >= reformMin(s) * 0.05); };
/** Keys of the lines on display, top to bottom. The newest office comes first among offices. */
export function rows(unfolded = false): string[] {
  const s = game(), all = visibleServices(s).reverse(), projects = visibleProjects(s).map((id) => `project.${id}`);
  // The next project and the one just announced stay in sight, the dearer ones wait at the bottom.
  const first = projects.filter((id, i) => !i || id === news.value?.id);
  return [
    ...(nearReform() ? ['reform'] : []), ...(seen('agents') ? ['agent'] : []),
    ...first, ...(unfolded ? all : choice(all)).map((id) => `room.${id}`), ...projects.filter((id) => !first.includes(id)),
  ];
}

// ---------- lines ----------
function Line({ id, name, level, what, price, part, wait, ready, icon, kind, onUse }: {
  /** Same id as the novelty it may be. */
  id: string; name: string; level?: string; what: string; price: string; part: number; wait?: string; ready: boolean; icon?: ComponentChildren; kind: string; onUse: () => void;
}) {
  const fresh = news.value?.id === id ? news.value.text : '';
  return (
    <li>
      <button type="button" class={`line ${kind}${fresh ? ' fresh' : ''}`} aria-disabled={!ready} style={{ '--v': Math.min(1, Math.max(0, part)).toFixed(3) }}
        onClick={(e) => { onUse(); /* The space bar goes back to the stamp after a click. */ if (e.detail) e.currentTarget.blur(); }}>
        {icon}
        <span class="what"><b>{name}{level && <i>{level}</i>}</b><span>{what}</span></span>
        <span class="price"><b>{price}</b>{wait && <span>{wait}</span>}</span>
        {fresh && <span class="told">{fresh}</span>}
      </button>
    </li>
  );
}
function Order({ item, onUse }: { item: Item; onUse: (go: () => void) => void }) {
  const s = game(), ui = t(), all = content(), { count, cost } = quote(item), ready = s.run.money >= cost, rate = numbers().income;
  const level = item.kind === 'agent' ? s.run.agents : item.kind === 'service' ? s.run.levels[item.id] : 0;
  const left = (cost - s.run.money) / rate, wait = !ready && rate > 0 && left < 5400 ? ui.waitFor(left) : undefined;
  if (!Number.isFinite(cost)) return null;
  return (
    <Line id={item.kind === 'agent' ? 'agents' : item.kind === 'service' ? `room.${item.id}` : `project.${item.id}`} kind={item.kind}
      name={item.kind === 'agent' ? ui.hire : item.kind === 'service' ? all.rooms[item.id].name : all.projects[item.id].name}
      level={item.kind === 'project' ? undefined : `${level ? `${item.kind === 'agent' ? '×' : `${ui.level}\u00a0`}${level}` : ''}${count > 1 ? ` +${count}` : ''}`.trim() || undefined}
      icon={item.kind === 'service' ? <RoomIcon id={item.id} /> : item.kind === 'agent' ? <AgentIcon /> : undefined}
      what={brings(item, count)} price={money(cost)} part={s.run.money / cost} wait={wait} ready={ready}
      onUse={() => onUse(() => buy(item))} />
  );
}
const AgentIcon = () => (
  <svg class="icon" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="15" r="8" /><path d="M8 40Q10 25 24 25T40 40Z" /><path class="desk-top" d="M4 38H44V45H4Z" /></svg>
);
function ReformLine({ onUse }: { onUse: (go: () => void) => void }) {
  const s = game(), ui = t(), ready = canReform(s), up = canPromote(s), min = reformMin(s), gain = cerfaGain({ ...s, run: { ...s.run, earned: Math.max(min, s.run.earned) } });
  return (
    <Line id="reform" kind="reform" name={up ? ui.promotion : ui.reform} what={up ? ui.promotionWhat : ui.reformWhat(num(gain, lang.value), cerfaRise(s.cerfaTotal, gain))}
      price={ready ? ui.toSign : money(min)} part={ready ? 1 : s.run.earned / min} ready={ready} onUse={() => onUse(openForm)} />
  );
}

const CALM_MS = 400;
export function List() {
  const ui = t(), s = game(), [unfolded, unfold] = useState(false), order = rows(unfolded), total = visibleServices(s).length;
  // Whatever slides under the finger must not be bought by accident.
  const last = useRef({ key: '', at: 0 }), key = order.join();
  if (last.current.key !== key) last.current = { key, at: last.current.key ? performance.now() : 0 };
  const guarded = (go: () => void) => { if (performance.now() - last.current.at > CALM_MS) go(); else deny(); };
  return (
    <>
      {s.stats.reforms > 0 && (
        <div class="bulk" role="group" aria-label={ui.bulk}>
          {BULKS.map((n) => <button type="button" key={n} aria-pressed={bulk.value === n} onClick={() => { bulk.value = n; }}>{n === 'max' ? ui.max : `×${n}`}</button>)}
        </div>
      )}
      <ul class="lines">
        {order.map((id) => {
          if (id === 'reform') return <ReformLine key={id} onUse={guarded} />;
          const at = id.indexOf('.'), name = id.slice(at + 1);
          const item: Item = id === 'agent' ? { kind: 'agent' } : id.startsWith('room.') ? { kind: 'service', id: name as RoomId } : { kind: 'project', id: name as ProjectId };
          return item.kind === 'project' && !PROJECTS[item.id] ? null : <Order key={id} item={item} onUse={guarded} />;
        })}
      </ul>
      {total > SHOWN && <button type="button" class="quiet" aria-expanded={unfolded} onClick={() => unfold(!unfolded)}>{unfolded ? ui.fold : ui.unfold(total - SHOWN)}</button>}
    </>
  );
}
