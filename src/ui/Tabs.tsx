import { useEffect, useRef } from 'preact/hooks';
import { afterDrawer, day, openPanel, panel, seen, sfx, t, wide, type PanelId } from '../app';
import { DailyPanel } from './panels/Daily';
import { FilePanel } from './panels/File';
import { ReformPanel } from './panels/Reform';
import { RoomsPanel } from './panels/Rooms';
import { RulesPanel } from './panels/Rules';

const ORDER: PanelId[] = ['rooms', 'rules', 'reform', 'daily', 'file'];
const shown = (id: PanelId) => id === 'rooms' || id === 'file' || seen(`show.${id}`);
const current = () => panel.value ?? (wide.value ? 'rooms' : null);

export function Tabs() {
  const on = current(), list = ORDER.filter(shown);
  const onKey = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const all = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role=tab]')];
    all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length]?.focus();
  };
  return (
    <div class="tabs" role="tablist" inert={on === 'daily' && !wide.value} aria-label={t().tabsLabel} onKeyDown={onKey}>
      {list.map((id) => (
        <button type="button" key={id} role="tab" id={`tab-${id}`} class="tab" aria-selected={on === id} aria-controls="drawer"
          tabIndex={on === id || (!on && id === list[0]) ? 0 : -1} onClick={() => openPanel(panel.value === id && !wide.value ? null : id)}>
          {t().tabs[id]}
          {!seen(`open.${id}`) && seen(`show.${id}`) && on !== id && <><i class="dot" /><span class="sr"> {t().isNew}</span></>}
        </button>
      ))}
    </div>
  );
}

export function Drawer() {
  const on = current(), body = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null), over = !wide.value && on !== null;
  useEffect(() => { if (body.current) body.current.scrollTop = 0; }, [on]);
  // On a phone the drawer covers what opened it. A visible tab keeps the focus, anything else hands it over and gets it back.
  useEffect(() => {
    if (!over || !on) return;
    const a = document.activeElement;
    if (!a?.closest('.tabs, .drawer') || a.closest('[inert]')) title.current?.focus();
    return () => {
      if (panel.peek() || wide.peek()) return;
      const b = document.activeElement;
      if (!b || b === document.body || !b.isConnected || b.closest('.tabs, [inert]')) afterDrawer(on)?.focus();
    };
  }, [on, over]);
  if (!on) return null;
  const shut = () => { sfx('page', 0.4); openPanel(null); };
  return (
    <section class="drawer" data-panel={on} id="drawer" role="tabpanel" aria-labelledby={`tab-${on}`} key={on}>
      <header><h2 ref={title} tabIndex={-1}>{t().tabs[on]}</h2><button type="button" class="shut" onClick={shut}>{t().close}</button></header>
      <div class="body" ref={body}>
        {on === 'rooms' && <RoomsPanel />}
        {on === 'rules' && <RulesPanel />}
        {on === 'reform' && <ReformPanel />}
        {on === 'daily' && <DailyPanel key={day.value} />}
        {on === 'file' && <FilePanel />}
      </div>
    </section>
  );
}
