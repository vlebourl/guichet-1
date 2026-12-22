import { useEffect, useRef } from 'preact/hooks';
import { activate, attachBoard, game, inspect, numbers, t, undoStep } from '../app';
import { PlanGrid } from './PlanGrid';

/** The canvas never re-renders: the board owns it. Its content is read from the grid laid over it. */
export function Plan() {
  const ref = useRef<HTMLCanvasElement>(null), { run } = game(), { ctx } = numbers(), ui = t();
  useEffect(() => attachBoard(ref.current!), []);
  return (
    <div class="plan">
      <canvas ref={ref} aria-hidden="true" />
      <PlanGrid id="plan" canvas={ref} label={ui.planLabel} help={ui.grid.help} rows={ctx.rows} grid={run.grid} blocked={ctx.blocked} route={run.route}
        onUse={activate} onUndo={undoStep} onInspect={inspect} />
    </div>
  );
}
