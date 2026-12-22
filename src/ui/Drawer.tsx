/** Before the first reform, a link to the records. After it, the three places worth a visit. */
import { useEffect, useRef } from 'preact/hooks';
import { affordableLaw, afterDrawer, day, game, openPanel, panel, seen, sfx, t, type PanelId } from '../app';
import { DailyPanel } from './panels/Daily';
import { FilePanel } from './panels/File';
import { ReformPanel } from './panels/Reform';

export function Nav() {
  const ui = t(), grown = game().stats.reforms > 0, on = panel.value;
  const list: PanelId[] = grown ? ['reform', ...(seen('daily') ? ['daily' as const] : []), 'file'] : ['file'];
  const calls = (id: PanelId) => (id === 'daily' ? !seen('open.daily') : id === 'reform' && affordableLaw());
  return (
    <nav class={grown ? 'nav' : 'nav alone'} aria-label={ui.places}>
      {list.map((id) => (
        <button type="button" key={id} aria-expanded={on === id} onClick={() => openPanel(on === id ? null : id)}>
          {ui.tabs[id]}{calls(id) && on !== id && <><i class="dot" /><span class="sr"> {ui.isNew}</span></>}
        </button>
      ))}
    </nav>
  );
}

export function Drawer() {
  const on = panel.value, title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!on) return;
    title.current?.focus();
    return () => { if (!panel.peek()) afterDrawer()?.focus(); };
  }, [on]);
  if (!on) return null;
  return (
    <section class="drawer" data-panel={on} aria-labelledby="drawer-title" key={on}>
      <header><h2 id="drawer-title" ref={title} tabIndex={-1}>{t().tabs[on]}</h2><button type="button" class="shut" onClick={() => { sfx('page', 0.4); openPanel(null); }}>{t().close}</button></header>
      <div class="body">
        {on === 'reform' && <ReformPanel />}
        {on === 'daily' && <DailyPanel key={day.value} />}
        {on === 'file' && <FilePanel />}
      </div>
    </section>
  );
}
