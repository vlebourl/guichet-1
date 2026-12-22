import { useEffect } from 'preact/hooks';
import { endTutorial, game, money, panel, setTool, step, t, tool, wide } from '../app';
import { roomCost } from '../core/engine';

const last = (now: string) => now === 'patience' || now === 'order' || now === 'reform';

/** Paper slip of the first minute. It never blocks: the game underneath stays fully playable. */
export function Lesson() {
  const now = step.value, ui = t();
  useEffect(() => {
    if (!now || !last(now)) return;
    const id = setTimeout(endTutorial, 25000);
    return () => clearTimeout(id);
  }, [now]);
  if (!now || (panel.value && !wide.value)) return null;
  const s = game();
  const text = now === 'stamp' ? ui.tutorial.stamp(money(Math.max(0, Math.ceil(roomCost(s, 'guichet') - s.run.money))))
    : ui.tutorial[now];
  const lost = (now === 'place' || now === 'second') && tool.value.kind !== 'place';
  return (
    <aside class="lesson frame" aria-label={ui.tutorialTitle}>
      <b>{ui.tutorialTitle}</b>
      <p role="status">{text}</p>
      {lost ? <button type="button" class="quiet" onClick={() => setTool({ kind: 'place', room: 'guichet' })}>{ui.build}</button>
        : <button type="button" class="quiet" onClick={endTutorial}>{last(now) ? ui.tutorialOk : ui.tutorialSkip}</button>}
    </aside>
  );
}
