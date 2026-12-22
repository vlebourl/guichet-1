/** The daily memo: same plan for everyone, one pen, unlimited attempts. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Board, DailyPuzzle, DailyScore } from '../../contracts';
import { content, game, lang, persist, recordDaily, sfx, t } from '../../app';
import { derive, newGame, simulateRoute } from '../../core/engine';
import type { Derived, GameState } from '../../core/types';
import { createBoard, medal, puzzleFor, scoreDaily, shareText, solveDaily } from '../modules';
import { Stamp } from '../kit';

/** Chapter with the same number of rows and no pillar, so the board lays out the puzzle grid as is. */
const FACADE_CHAPTER = 2;
const best = new Map<string, number>();

function facade(p: DailyPuzzle): { state: GameState; derived: (route: number[]) => Derived } {
  const state = newGame(0);
  state.chapter = FACADE_CHAPTER;
  state.settings = game().settings;
  state.run.grid = p.ctx.grid;
  const base = derive(state);
  return {
    state,
    derived: (route) => {
      const main = simulateRoute(p.ctx, route, p.patience), cracks = main.crackAt >= 0;
      return {
        ...base, ctx: p.ctx, valid: main.steps.length > 0, patience: p.patience, maxRoute: p.maxRoute, arrivals: 0.7, capacity: 1, flow: main.steps.length ? 0.7 : 0,
        bottleneck: -1, crackShare: cracks ? 1 : 0, main, // The board shows what each visitor leaves at the exit: here it is time, not money.
        outcomes: [{ id: 'usager', share: 1, result: main, value: main.minutes, cracks }],
        valuePerVisitor: main.value, minutesPerVisitor: main.minutes, income: 0, minutesPerSec: 0, tapValue: 0,
      };
    },
  };
}
const minutes = (n: number) => `${Math.round(n).toLocaleString(lang.value)} min`;

export function DailyPanel() {
  const ui = t(), canvas = useRef<HTMLCanvasElement>(null), board = useRef<Board | null>(null);
  const p = useMemo(() => puzzleFor(new Date()), []);
  const record = game().daily.find((x) => x.date === p.date);
  const [route, setRoute] = useState<number[]>(record?.route ?? []);
  const [minister, setMinister] = useState<number | null>(best.get(p.date) ?? null);
  const [shared, setShared] = useState<'' | 'copied' | 'failed'>('');
  const score: DailyScore | null = route.length ? scoreDaily(p, route) : null;
  const live = useRef(useMemo(() => ({ ...facade(p), numbers: null as Derived | null }), []));

  const show = (next: number[]) => {
    const l = live.current;
    l.state.run.route = next; l.numbers = l.derived(next);
    setRoute(next);
  };
  useEffect(() => {
    const l = live.current;
    l.state.run.route = route; l.numbers = l.derived(route);
    const b = createBoard(canvas.current!, {
      state: () => l.state, derived: () => l.numbers!, sfx, money: minutes,
      onStamp: () => 0, onPlace: () => false, onMove: () => false, onSell: () => false, onInspect: () => {}, onInspector: () => 0,
      onRoute: (tiles, final) => {
        if (!final) { setRoute(tiles); return; }
        if (!tiles.length) { setRoute(l.state.run.route); return; }
        show(tiles.slice(0, p.maxRoute));
      },
    });
    board.current = b;
    b.setTool({ kind: 'route' });
    b.resize();
    const ro = new ResizeObserver(() => b.resize());
    ro.observe(canvas.current!);
    let id = 0, last = performance.now();
    const loop = (now: number) => {
      b.frame(Math.min(0.25, Math.max(0, (now - last) / 1000)), now);
      last = now; id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    const think = best.has(p.date) ? 0 : window.setTimeout(() => { const m = solveDaily(p).minutes; best.set(p.date, m); setMinister(m); }, 250);
    return () => { cancelAnimationFrame(id); clearTimeout(think); ro.disconnect(); b.destroy(); };
  }, []);

  // The record waits for the Minister, whose score decides the medal.
  const settled = live.current.state.run.route === route;
  useEffect(() => {
    if (!settled || !score?.survived || minister === null) return;
    if (recordDaily({ date: p.date, best: score.minutes, medal: medal(score.minutes, minister), route })) { persist(); sfx('stamp'); }
  }, [route, minister]);

  const kept = game().daily.find((x) => x.date === p.date);
  const top = Math.max(kept?.best ?? 0, settled && score?.survived ? score.minutes : 0);
  const rank = minister !== null && top > 0 ? medal(top, minister) : null;
  const share = async () => {
    if (!top || rank === null) return;
    const text = shareText(p, { ...scoreDaily(p, kept?.route ?? route) }, rank, lang.value);
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      setShared('copied');
    } catch (e) { if ((e as Error).name !== 'AbortError') setShared('failed'); }
    setTimeout(() => setShared(''), 2500);
  };
  const rule = content().foreignRules[p.ctx.rule];
  const left = score ? Math.ceil(simulateRoute(p.ctx, route, p.patience).patienceLeft) : p.patience;
  const status = !score ? ui.dailyEmpty : !score.survived ? ui.dailyCracked
    : minister === null ? ui.dailyThinking : `${ui.dailySteps(route.length, p.maxRoute)} · ${ui.patience} ${left}/${p.patience}`;
  return (
    <>
      <dl class="trio frame">
        <div><dt>{ui.dailyCurrent}</dt><dd class={score && !score.survived ? 'red' : undefined}>{score ? minutes(score.minutes) : '—'}</dd></div>
        <div><dt>{ui.dailyBest}</dt><dd>{top ? minutes(top) : '—'}</dd></div>
        <div><dt>{ui.dailyMinister}</dt><dd>{minister === null ? '…' : minutes(minister)}</dd></div>
      </dl>
      <p class={`dailystatus${score && !score.survived ? ' tag' : ''}`} role="status">{status}</p>
      <div class="dailyplan"><canvas ref={canvas} role="img" aria-label={ui.dailyNo(p.number)} /></div>
      <div class="buys">
        <button type="button" class="buy" aria-disabled={rank === null} onClick={share}>{shared === 'copied' ? ui.dailyCopied : ui.dailyShare}</button>
        {route.length > 0 && <button type="button" class="buy ghost" onClick={() => { show([]); sfx('undo'); }}>{ui.dailyClear}</button>}
        {kept && kept.route.join() !== route.join() && <button type="button" class="buy ghost" onClick={() => show(kept.route)}>{ui.dailyReplay}</button>}
      </div>
      {shared === 'failed' && <p class="error" role="alert">{ui.dailyCopyFailed}</p>}
      <div class="verdict"><h3>{ui.dailyMedal}</h3>{rank !== null ? <Stamp key={rank} text={ui.medals[rank]} slam /> : <span class="fine">{ui.dailyNone}</span>}</div>
      <section class="box frame">
        <h3>{ui.dailyNo(p.number)}</h3>
        <p>{ui.dailyIntro(p.maxRoute)}</p>
        <p><b>{ui.dailyRule}</b> · {rule.name}. {rule.rule}</p>
      </section>
    </>
  );
}
