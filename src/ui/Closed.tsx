/** Cards shown instead of the game: another tab holds it, or its save cannot be read. */
import { useState } from 'preact/hooks';
import { damage, mode, openFile, restart, t, takeOver } from '../app';
import { Leaf } from './kit';

function Elsewhere() {
  const ui = t().elsewhere;
  return (
    <Leaf title={ui.title}>
      <p class="prose">{ui.body}</p>
      <button type="button" class="buy wide" onClick={() => void takeOver()}>{ui.take}</button>
      <p class="fine">{ui.note}</p>
    </Leaf>
  );
}

function Damaged() {
  const ui = t().damaged, found = damage.value;
  const [out, setOut] = useState(false), [said, setSaid] = useState<'' | 'copied' | 'still'>(''), [ask, setAsk] = useState(false);
  if (!found) return null;
  const copy = async () => {
    setOut(true);
    try { await navigator.clipboard.writeText(found.raw); setSaid('copied'); } catch { setSaid(''); }
  };
  const retry = () => { openFile(); if (mode.peek() === 'unreadable') setSaid('still'); };
  return (
    <Leaf title={ui.title}>
      <p class="prose">{ui[found.reason]}</p>
      <p>{ui.kept}</p>
      <button type="button" class="buy wide" onClick={copy}>{said === 'copied' ? ui.copied : ui.copy}</button>
      {out && <textarea readOnly aria-label={ui.field} value={found.raw} onFocus={(e) => e.currentTarget.select()} />}
      <button type="button" class="buy ghost wide" onClick={retry}>{ui.retry}</button>
      <p role="status" class="error">{said === 'still' ? ui.still : ''}</p>
      <button type="button" class={`quiet${ask ? ' red' : ''}`} onBlur={() => setAsk(false)} onClick={() => (ask ? restart() : setAsk(true))}>{ask ? ui.confirm : ui.restart}</button>
    </Leaf>
  );
}

export function Closed() {
  return mode.value === 'elsewhere' ? <Elsewhere key="elsewhere" /> : mode.value === 'unreadable' ? <Damaged key="damaged" /> : null;
}
