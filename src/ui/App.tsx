import { Closed } from './Closed';
import { Alert, Head, RouteSheet, Ticker, Tools } from './Desk';
import { Drawer, Tabs } from './Tabs';
import { Lesson } from './Lesson';
import { Modals } from './modals/Modals';
import { Plan } from './Plan';
import { game, mode, panel, step, t, toasts, wide } from '../app';
import { chapterOf } from '../core/engine';
import { Stamp } from './kit';

export function App() {
  if (mode.value !== 'open') return <Closed />;
  // A phone drawer hides the plan: what it hides cannot be reached either.
  const hidden = panel.value !== null && !wide.value;
  return (
    <div class="app" data-tall={chapterOf(game()).rows >= 6}>
      <Head />
      <main class="stage">
        <div class={`desk${step.value ? ' taught' : ''}`} inert={hidden}>
          <Ticker />
          <Plan />
          <RouteSheet />
          <div><Alert /><Tools /></div>
        </div>
        <Lesson />
        <div class={`toasts${hidden ? ' low' : ''}`} role="status">
          {toasts.value.map((x) => x.stamp
            ? <Stamp key={x.id} text={x.text ?? x.title} sub={x.text && x.title} slam />
            : <p key={x.id} class="note">{x.title}</p>)}
        </div>
      </main>
      <aside class="side" aria-label={t().tabsLabel}><Tabs /><Drawer /></aside>
      <Modals />
    </div>
  );
}
