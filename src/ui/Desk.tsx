/** Everything around the plan: header, ticker, average visitor sheet, tools. */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { content, draft, dropBlueprint, exportSave, game, lang, money, numbers, openPanel, restored, saveFailed, seen, setTool, sfx, step, t, toast, tool } from '../app';
import { goalOf, ZEAL_BOOST } from '../core/engine';
import { duration, num } from '../core/format';
import { Bar } from './kit';
import { TUTORIAL_DONE } from './tutorial';

export function Head() {
  const s = game(), d = numbers(), ui = t(), goal = goalOf(s), part = s.chapterMinutes / goal;
  const boost = s.run.zealLeft > 0, c = content().chapters[s.chapter];
  return (
    <header class="head">
      <div class="formline">
        <span>{s.universe > 1 ? ui.universe(s.universe) : ui.formNo}</span>
        <span>{c.place}</span>
      </div>
      <div class="cashline">
        <span class="cash" aria-label={ui.cash}>{money(s.run.money)}</span>
        <span class="rate" data-boost={boost} aria-label={ui.perSecond}>+{money(d.income * (boost ? ZEAL_BOOST : 1))}/s</span>
      </div>
      <div class="wasted frame">
        <dl>
          <dt>{part >= 1 ? <b class="red">{ui.promotionReady}</b> : ui.wasted}</dt>
          <dd>{duration(s.chapterMinutes, lang.value)} <span class="fine">{ui.goalOf(duration(goal, lang.value))}</span></dd>
        </dl>
        <Bar value={part} label={ui.toPromotion} />
      </div>
    </header>
  );
}

/** One memo at a time. A memo wider than the line unrolls once, then stays. */
export function Ticker() {
  lang.value;
  const box = useRef<HTMLDivElement>(null), text = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(() => Math.floor(Math.random() * 997)), [over, setOver] = useState(0);
  const chapter = game().chapter, notes = [...content().ticker[0], ...(content().ticker[chapter + 1] ?? []), ...(game().universe > 1 ? content().ticker[8] ?? [] : [])];
  const note = notes[n % notes.length] ?? '';
  useEffect(() => {
    const id = setInterval(() => setN((x) => x + 1 + Math.floor(Math.random() * 7)), 16000);
    return () => clearInterval(id);
  }, []);
  useLayoutEffect(() => {
    setOver(Math.max(0, text.current!.offsetWidth - box.current!.clientWidth));
  }, [note]);
  const on = seen(TUTORIAL_DONE) && !step.value;
  return (
    <div class="ticker" ref={box}>
      <span ref={text} key={note} class={over ? 'roll' : undefined} style={{ '--over': `${over}px`, '--t': `${(over / 45).toFixed(1)}s`, visibility: on ? 'visible' : 'hidden' }}>
        <b>{t().ticker}</b>{note}
      </span>
    </div>
  );
}

/** The key information of the game: what the drawn route does to the plain visitor, live. */
export function RouteSheet() {
  const s = game(), drawing = draft.value, d = drawing ?? numbers(), ui = t(), { main } = d;
  const dead = main.crackAt >= 0, n = drawing ? main.steps.length : s.run.route.length;
  const jam = d.bottleneck >= 0 ? s.run.grid[d.bottleneck] : null;
  const left = dead ? 0 : main.patienceLeft;
  const status = !d.valid ? '' : dead ? (main.crackAt >= main.steps.length ? ui.cracksExit : ui.cracksAt(main.crackAt + 1))
    : jam ? `${ui.bottleneck} : ${content().rooms[jam.room].short}`.replace(' :', lang.value === 'fr' ? '\u00a0:' : ':') : drawing ? ui.drafting : '';
  if (!d.valid) {
    return (
      <section class="sheet" aria-label={ui.sheetTitle}>
        <header><span>{ui.sheetTitle}</span></header>
        <div class="cells frame" style={{ display: 'block' }}><div style={{ height: '39px', display: 'grid', alignItems: 'center' }}>{ui.noRoute}</div></div>
      </section>
    );
  }
  return (
    <section class={`sheet${step.value === 'patience' ? ' point' : ''}`} data-draft={!!drawing} aria-label={ui.sheetTitle}>
      <header><span>{ui.sheetTitle}</span><span class={dead ? 'tag' : undefined}>{status}</span></header>
      <dl class="cells frame">
        <div class={drawing && n >= d.maxRoute ? 'bad' : undefined}><dt>{ui.steps}</dt><dd>{n}/{d.maxRoute}</dd></div>
        <div class={left / d.patience < 0.2 ? 'bad' : undefined}>
          <dt>{ui.patience}</dt><dd>{Math.ceil(left)}/{Math.round(d.patience)}</dd>
          <div class="life" style={{ '--v': (100 * left) / d.patience, padding: 0, border: 0 }}><i /></div>
        </div>
        <div class={dead ? 'bad' : undefined}><dt>{ui.dossier}</dt><dd>{money(main.value)}</dd></div>
        <div class={d.crackShare > 0 ? 'bad' : undefined}><dt>{ui.cracks}</dt><dd>{num(Math.round(d.crackShare * 100), lang.value)}{lang.value === 'fr' ? '\u00a0' : ''}%</dd></div>
      </dl>
    </section>
  );
}

/** Stays under the plan for as long as the game is at risk. */
export function Alert() {
  const ui = t();
  const copy = async () => {
    try { await navigator.clipboard.writeText(exportSave()); toast(ui.save.exported); } catch { openPanel('file'); }
  };
  if (saveFailed.value) return <div class="alert" role="alert"><span>{ui.alert.failed}</span><button type="button" onClick={copy}>{ui.alert.copy}</button></div>;
  if (restored.value) return <div class="alert" role="alert"><span>{ui.alert.restored}</span><button type="button" onClick={() => { restored.value = false; }}>{ui.alert.ok}</button></div>;
  return null;
}

export function Tools() {
  const s = game(), ui = t(), on = tool.value;
  if (on.kind === 'place') {
    return (
      <div class="placing frame" role="status">
        <span>{ui.placing(content().rooms[on.room].name)}</span>
        <button type="button" onClick={() => setTool({ kind: 'stamp' })}>{ui.cancel}</button>
      </div>
    );
  }
  const { zeal, zealLeft } = s.run, boxes = Math.round(zeal * 10), hint = step.value;
  const pick = (kind: 'stamp' | 'route' | 'sell') => { sfx('page', 0.4); setTool({ kind }); };
  const button = (kind: 'stamp' | 'route' | 'sell', point: boolean) => (
    <button type="button" class={`tool frame${point ? ' point' : ''}`} data-tool={kind} aria-pressed={on.kind === kind} title={ui.toolHint[kind]} onClick={() => pick(kind)}>
      {ui.tool[kind]}
      {kind === 'stamp' && s.stats.taps > 0 && (zealLeft > 0
        ? <small class="typed">{ui.zealOn(Math.ceil(zealLeft))}</small>
        : <span class="zeal" role="img" aria-label={`${ui.zeal} ${boxes}/10`}>{Array.from({ length: 10 }, (_, i) => <i key={i} class={i < boxes ? 'on' : undefined} />)}</span>)}
    </button>
  );
  return (
    <div>
      {s.run.blueprint && <div class="slip"><span>{ui.rebuilding}</span><button type="button" class="quiet" onClick={dropBlueprint}>{ui.rebuildStop}</button></div>}
      <div class="tools" role="group" aria-label={ui.tools}>
        {button('stamp', hint === 'stamp' && on.kind !== 'stamp')}
        {button('route', (hint === 'route' || hint === 'retrace') && on.kind !== 'route')}
        {seen('show.sell') && button('sell', false)}
      </div>
    </div>
  );
}
