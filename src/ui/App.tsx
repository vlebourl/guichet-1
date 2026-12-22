import { game, mode, panel, seen, t, wide } from '../app';
import { Closed } from './Closed';
import { Drawer, Nav } from './Drawer';
import { List, rows } from './List';
import { Modals } from './modals/Modals';
import { PenStrip } from './Pen';
import { Plan } from './Plan';
import { Alert, Patience, Press, Till } from './Till';

export function App() {
  if (mode.value !== 'open') return <Closed />;
  // What an open drawer hides cannot be reached either.
  const open = panel.value !== null, { run, stats } = game();
  return (
    <div class="app" data-size={run.manual || run.rows > 4 ? 'plan' : rows().length > 3 ? 'long' : 'short'} data-nav={stats.reforms > 0}>
      <main class="desk" inert={open && !wide.value}>
        <h1 class="sr">{t().appName}</h1>
        <Alert />
        <Till />
        <Plan />
        <PenStrip />
        {seen('patience') && <Patience />}
        <Press />
      </main>
      <section class="orders" aria-label={t().orders} inert={open}><List /></section>
      <Nav />
      <Drawer />
      <Modals />
    </div>
  );
}
