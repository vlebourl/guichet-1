/** The figures that sum the game up, and the only button that matters at first. */
import { useRef } from 'preact/hooks';
import { draft, exportSave, game, lang, money, numbers, openPanel, restored, saveFailed, seen, span, stamp, t, toast } from '../app';
import { goalOf } from '../core/engine';
import { num } from '../core/format';
import { Bar } from './kit';

/** « 2 usagers/s × 14 € = 28 €/s ». */
function Equation() {
  const d = draft.value ?? numbers(), text = t().equation(num(d.flow, lang.value), d.flow, money(d.valuePerVisitor), money(d.income));
  return <p class="equation" data-long={text.length > 36}>{text}</p>;
}
/** The real measure of the game. After three reforms it leads somewhere: the next post. */
function Wasted() {
  const s = game(), ui = t(), goal = s.stats.reforms >= 3 && s.chapterMinutes < goalOf(s);
  return (
    <div class="wasted">
      <p>{ui.wasted}&nbsp;<b>{span(s.stats.minutes)}</b></p>
      {goal && <Bar quiet value={s.chapterMinutes / goalOf(s)} label={ui.promotionAt(span(goalOf(s)))} />}
    </div>
  );
}
export function Till() {
  const s = game();
  return (
    <header class="till">
      <p class="cash">{money(s.run.money)}</p>
      {seen('equation') && s.run.agents > 0 && <Equation />}
      {seen('minutes') && <Wasted />}
    </header>
  );
}

/** One bar: what an ordinary visitor has gone through when he reaches the way out. */
export function Patience() {
  const d = draft.value ?? numbers(), ui = t(), used = (d.main.patienceMax - Math.max(0, d.main.patienceLeft)) / d.main.patienceMax, lost = d.crackShare;
  return (
    <div class="patience" data-hot={lost > 0.3}>
      <p><b>{ui.patience}</b><span>{lost > 0.004 ? ui.crackShare(Math.max(1, Math.round(lost * 100))) : ui.nobodyCracks}</span></p>
      <Bar quiet value={d.main.crackAt >= 0 ? 1 : used} label={ui.patience} />
    </div>
  );
}

/** The stamp. It strikes as soon as the finger lands; held down, it does nothing more. */
export function Press() {
  const held = useRef(false);
  return (
    <button type="button" class="press"
      onPointerDown={(e) => { if (e.button === 0) { held.current = true; stamp(); } }}
      onClick={(e) => { if (!held.current || e.detail === 0) stamp(); held.current = false; }}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.repeat) e.preventDefault(); }}
      onContextMenu={(e) => e.preventDefault()}>
      {t().stamp}
    </button>
  );
}

/** Two accidents worth a line: nothing is being saved, or an older copy took over. */
export function Alert() {
  const ui = t().alert;
  const copy = async () => {
    try { await navigator.clipboard.writeText(exportSave()); toast(t().save.exported); } catch { openPanel('file'); }
  };
  if (saveFailed.value) return <div class="alert" role="alert"><span>{ui.failed}</span><button type="button" onClick={copy}>{ui.copy}</button></div>;
  if (restored.value) return <div class="alert" role="alert"><span>{ui.restored}</span><button type="button" onClick={() => { restored.value = false; }}>{ui.ok}</button></div>;
  return null;
}
