/** Second reform onwards: the player may draw the route himself, and may give it back. */
import { draft, game, lang, money, numbers, seen, structure, t, takePen } from '../app';
import { autoPlan, derive } from '../core/engine';

let auto = { at: -1, value: 0 };
/** What the clerks would make of the same building. */
function byDefault(): number {
  if (auto.at !== structure()) {
    const s = game(), copy = { ...s, stats: { ...s.stats }, run: { ...s.run, grid: [...s.run.grid], route: [...s.run.route] } };
    autoPlan(copy);
    auto = { at: structure(), value: derive(copy).valuePerVisitor };
  }
  return auto.value;
}
export function PenStrip() {
  const s = game(), ui = t().pen;
  if (!seen('pen')) return null;
  if (!s.run.manual) return <div class="pen"><button type="button" class="quiet" onClick={() => takePen(true)}>{ui.take}</button></div>;
  const yours = (draft.value ?? numbers()).valuePerVisitor, theirs = byDefault(), more = Math.round((yours / theirs - 1) * 100);
  return (
    <div class="pen manual">
      <p><span>{ui.auto} <b>{money(theirs)}</b></span><span class={yours < theirs ? 'red' : 'blue'}>{ui.you} <b>{money(yours)}</b>{more ? ` (${more > 0 ? '+' : '−'}${Math.abs(more).toLocaleString(lang.value)}${lang.value === 'fr' ? '\u00a0' : ''}%)` : ''}</span></p>
      <button type="button" class="quiet" onClick={() => takePen(false)}>{ui.give}</button>
    </div>
  );
}
