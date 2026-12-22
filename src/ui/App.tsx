import { Drawer, Tabs } from './Tabs';
import { Head, RouteSheet, Ticker, Tools } from './Desk';
import { Lesson } from './Lesson';
import { Modals } from './modals/Modals';
import { Plan } from './Plan';
import { game, panel, step, t, toasts, wide } from '../app';
import { chapterOf } from '../core/engine';
import { Stamp } from './kit';

export function App() {
  return (
    <div class="app" data-tall={chapterOf(game()).rows >= 6}>
      <Head />
      <main class="stage">
        <div class={`desk${step.value ? ' taught' : ''}`}>
          <Ticker />
          <Plan />
          <RouteSheet />
          <Tools />
        </div>
        <Lesson />
        <div class={`toasts${panel.value && !wide.value ? ' low' : ''}`} role="status">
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
