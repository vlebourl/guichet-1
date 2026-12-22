/** Cards shown instead of the game: another tab holds it, or its save cannot be read. */
import { useState } from 'preact/hooks';
import { damage, mode, openFile, restart, t, takeOver } from '../app';
import { Leaf } from './kit';

function Elsewhere() {
  const ui = t().elsewhere;
  return (
    <Leaf title={ui.title} foot={<button type="button" class="buy wide" onClick={() => void takeOver()}>{ui.take}</button>}>
      <p class="prose">{ui.body}</p>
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
    <Leaf title={ui.title} foot={<div class="signing"><button type="button" class="buy ghost" onClick={retry}>{ui.retry}</button><button type="button" class="buy" onClick={copy}>{said === 'copied' ? ui.copied : ui.copy}</button></div>}>
      <p class="prose">{ui[found.reason]}</p>
      <p>{ui.kept}</p>
      {out && <textarea readOnly aria-label={ui.field} value={found.raw} onFocus={(e) => e.currentTarget.select()} />}
      <p role="status" class="error">{said === 'still' ? ui.still : ''}</p>
      <button type="button" class={`quiet${ask ? ' red' : ''}`} onBlur={() => setAsk(false)} onClick={() => (ask ? restart() : setAsk(true))}>{ask ? ui.confirm : ui.restart}</button>
    </Leaf>
  );
}

export function Closed() {
  return mode.value === 'elsewhere' ? <Elsewhere key="elsewhere" /> : mode.value === 'unreadable' ? <Damaged key="damaged" /> : null;
}
