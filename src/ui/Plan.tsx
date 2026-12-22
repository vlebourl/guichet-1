import { useEffect, useRef } from 'preact/hooks';
import { activate, attachBoard, game, inList, news, numbers, t, toasts, undoStep } from '../app';
import { FloatingStamp } from './kit';
import { PlanGrid } from './PlanGrid';

/** The canvas never re-renders: the board owns it. With the pen in hand, its content is read from the grid laid over it. */
export function Plan() {
  const ref = useRef<HTMLCanvasElement>(null), { run } = game(), { ctx } = numbers(), ui = t(), slip = news.value;
  useEffect(() => attachBoard(ref.current!), []);
  return (
    <div class="plan">
      <canvas ref={ref} aria-hidden="true" />
      {run.manual && <PlanGrid id="plan" canvas={ref} label={ui.planLabel} help={ui.grid.help} rows={ctx.rows} cols={ctx.cols} grid={run.grid} blocked={ctx.blocked} route={run.route}
        onUse={activate} onUndo={undoStep} />}
      <div class="slips" data-low={slip?.id === 'patience' || slip?.id === 'pen' || run.manual} role="status">
        {slip && !inList(slip.id) && <p key={slip.id} class="slip">{slip.text}</p>}
        {toasts.value.slice(-1).map((x) => (x.stamp ? <FloatingStamp key={x.id} toast={x} /> : <p key={x.id} class="slip">{x.title}</p>))}
      </div>
    </div>
  );
}
