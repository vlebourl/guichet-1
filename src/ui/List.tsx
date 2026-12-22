/** Everything that can be ordered, one button per thing. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { arrival, bulk, buy, content, deny, game, lang, money, news, numbers, openForm, projectNow, quote, seen, structure, t, type Bulk, type Item } from '../app';
import { canPromote, canReform, cerfaGain, derive, gainOf, nextDouble, nextUp, visibleServices, type Upcoming } from '../core/engine';
import { num } from '../core/format';
import type { RoomId } from '../core/types';
import { cerfaRise } from './panels/Reform';
import { RoomIcon } from './RoomIcon';

const BULKS: Bulk[] = [1, 10, 100, 'max'];

// ---------- what a purchase brings ----------
let stamp = '';
interface Gain { value: number; income: number; cracks: number }
const known = new Map<string, Gain>();
/** Measured by the engine, once per change of the building. */
function gain(x: Item, n: number): Gain {
  const now = `${structure()}`, key = `${x.kind === 'agent' ? x.kind : x.id}|${n}`;
  if (now !== stamp) { stamp = now; known.clear(); }
  let g = known.get(key);
  if (!g) {
    const m = gainOf(game(), x.kind === 'project' ? x : { ...x, n });
    known.set(key, g = { value: m.valuePerVisitor, income: m.income, cracks: m.crackShare });
  }
  return g;
}
function brings(x: Item, n: number): string {
  const s = game(), ui = t(), all = content();
  // Side by side, everything is counted in the same money per second: the best deal can be read off.
  if (x.kind === 'agent' && crowded()) return ui.moreIncome(money(gain(x, n).income));
  if (x.kind === 'agent') {
    const more = derive({ ...s, run: { ...s.run, agents: s.run.agents + n } }).flow - numbers().flow;
    return ui.moreVisitors(num(more, lang.value), more);
  }
  const { value, income, cracks } = gain(x, n), now = numbers().crackShare;
  // What calms people down says so in people.
  if (cracks < -0.005 && seen('patience')) return ui.fewerCracks(Math.round(now * 100), Math.round((now + cracks) * 100));
  if (x.kind === 'project') return all.projects[x.id].effect;
  if (value <= 0.04) return all.rooms[x.id].effect;
  const level = s.run.levels[x.id], at = level ? nextDouble(x.id, level) : null;
  return (crowded() ? ui.moreIncome(money(income)) : ui.moreMoney(money(value))) + (at ? ` · ${ui.doubleAt(at)}` : '');
}

// ---------- order ----------
/** Up to three things for sale: full lines. Beyond, two columns, so that everything stays in sight. */
const LINES = 3;
/** Whatever is for sale keeps its place for the whole game: clerks, then services in the order they were discovered. */
function stock(): Item[] {
  const s = game();
  return [...(seen('agents') ? [{ kind: 'agent' } as const] : []), ...visibleServices(s).filter((id) => id !== arrival.value).map((id) => ({ kind: 'service', id }) as const)];
}
const crowded = () => stock().length > LINES;
/** Buying by the dozen: a perk of the first reform. */
const manyAtOnce = () => game().stats.reforms > 0;
/** Time to give the list more room. */
export const grown = () => stock().length >= LINES || manyAtOnce();
/** One place, always the same, for whatever is new: a service just discovered, a project, or what comes next. */
function slot(): { item: Item } | { next: Upcoming } | null {
  const id = arrival.value, project = projectNow();
  if (id) return { item: { kind: 'service', id } };
  if (project) return { item: { kind: 'project', id: project } };
  const next = nextUp(game());
  return next && { next };
}

// ---------- lines ----------
function Line({ id, name, level, what, price, part, wait, ready, icon, kind, onUse }: {
  /** Same id as the novelty it may be. */
  id: string; name: string; level?: string; what: string; price: string; part: number; wait?: string; ready: boolean; icon?: ComponentChildren; kind: string; onUse: () => void;
}) {
  const fresh = news.value?.id === id;
  return (
    <li>
      <button type="button" class={`line ${kind}${fresh ? ' fresh' : ''}`} aria-disabled={!ready} style={{ '--v': Math.min(1, Math.max(0, part)).toFixed(3) }}
        onClick={(e) => { onUse(); /* The space bar goes back to the stamp after a click. */ if (e.detail) e.currentTarget.blur(); }}>
        {icon}
        <span class="what"><b>{name}{level && <i>{level}</i>}</b><span>{what}</span></span>
        <span class="price"><b>{price}</b>{wait && <span>{wait}</span>}</span>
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
      name={item.kind === 'agent' ? (crowded() ? ui.agent : ui.hire) : item.kind === 'service' ? all.rooms[item.id].name : all.projects[item.id].name}
      level={item.kind === 'project' ? undefined : `${level ? `${item.kind === 'agent' ? '×' : crowded() ? '' : `${ui.level}\u00a0`}${level}` : ''}${count > 1 && !crowded() ? ` +${count}` : ''}`.trim() || undefined}
      icon={item.kind === 'service' ? <RoomIcon id={item.id} /> : item.kind === 'agent' ? <AgentIcon /> : undefined}
      what={brings(item, count)} price={money(cost)} part={s.run.money / cost} wait={wait ?? (count > 1 && crowded() ? `+${count}` : undefined)} ready={ready}
      onUse={() => onUse(() => buy(item))} />
  );
}
const AgentIcon = () => (
  <svg class="icon" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="15" r="8" /><path d="M8 40Q10 25 24 25T40 40Z" /><path class="desk-top" d="M4 38H44V45H4Z" /></svg>
);
/** Ready to be signed: the only line in red. */
function ReformLine({ onUse }: { onUse: (go: () => void) => void }) {
  const s = game(), ui = t(), up = canPromote(s), gain = cerfaGain(s);
  return (
    <Line id="reform" kind="reform" name={up ? ui.promotion : ui.reform} what={up ? ui.promotionWhat : ui.reformWhat(num(gain, lang.value), cerfaRise(s.cerfaTotal, gain))}
      price={ui.toSign} part={1} ready onUse={() => onUse(openForm)} />
  );
}

/** Nothing to buy yet: what the player is working towards. */
function Soon({ next }: { next: Upcoming }) {
  const ui = t(), room = next.key.startsWith('room.') ? content().rooms[next.key.slice(5) as RoomId] : undefined;
  return (
    <li>
      <div class="line soon" style={{ '--v': next.part.toFixed(3) }}>
        <span class="what"><b>{ui.soon}{lang.value === 'fr' ? '\u00a0' : ''}: {room?.name ?? ui.soonWhat[next.key]}</b>{next.level && <span>{ui.soonLevel(...next.level)}</span>}{next.sum && <span>{ui.sumSoon(money(next.sum[0]), money(next.sum[1]))}</span>}</span>
      </div>
    </li>
  );
}

const CALM_MS = 600;
const nameOf = (x: Item) => (x.kind === 'agent' ? x.kind : `${x.kind}.${x.id}`);
export function List() {
  const ui = t(), s = game(), items = stock(), tight = items.length > LINES, first = slot(), many = manyAtOnce(), reform = seen('reform') && canReform(s);
  // Whatever slides under the finger must not be bought by accident.
  const last = useRef({ key: '', at: 0 }), key = [many, reform, tight, first && 'item' in first ? nameOf(first.item) : '', ...items.map(nameOf)].join();
  if (last.current.key !== key) last.current = { key, at: last.current.key ? performance.now() : 0 };
  // A reform to sign, or a new game: both begin at the top of the list.
  useEffect(() => { document.querySelector('.orders')?.scrollTo(0, 0); }, [reform, s.stats.reforms]);
  const guarded = (go: () => void) => { if (performance.now() - last.current.at > CALM_MS) go(); else deny(); };
  const news = first && <ul class={`lines slot${tight ? ' pinned' : ''}`}>{'item' in first ? <Order key={nameOf(first.item)} item={first.item} onUse={guarded} /> : <Soon next={first.next} />}</ul>;
  return (
    <>
      {reform && <ul class={`lines slot${tight ? ' tall' : ''}`}><ReformLine onUse={guarded} /></ul>}
      {tight && news}
      {many && (
        <div class="bulk" role="group" aria-label={ui.bulk}>
          {BULKS.map((n) => <button type="button" key={n} aria-pressed={bulk.value === n} onClick={() => { bulk.value = n; }}>{n === 'max' ? ui.max : `×${n}`}</button>)}
        </div>
      )}
      <ul class={`lines${tight ? ' tight' : ''}`}>{items.map((x) => <Order key={nameOf(x)} item={x} onUse={guarded} />)}</ul>
      {!tight && news}
    </>
  );
}
