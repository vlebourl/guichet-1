import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { content, exportSave, game, importSave, lang, money, resetSave, saveFailed, seen, setSetting, share, span, t } from '../../app';
import { ACHIEVEMENTS } from '../../core/achievements';
import { num, realTime } from '../../core/format';
import { Check, Figures } from '../kit';
import { routeShare } from '../share';

const LANGS = [['fr', 'Français'], ['en', 'English']] as const;

function SettingsForm() {
  const { settings: v } = game(), ui = t().set;
  const slider = (key: 'sound' | 'music') => (
    <label class="field"><b>{ui[key]}</b>
      <input type="range" min={0} max={1} step={0.05} value={v[key]} aria-valuetext={`${Math.round(v[key] * 100)} %`} onInput={(e) => setSetting(key, Number(e.currentTarget.value))} />
    </label>
  );
  return (
    <div>
      <div class="seg" role="group" aria-label={ui.lang}>
        {LANGS.map(([id, name]) => <button type="button" key={id} lang={id} aria-pressed={v.lang === id} onClick={() => setSetting('lang', id)}>{name}</button>)}
      </div>
      {slider('sound')}{slider('music')}
      <div>
        {(['dark', 'haptics', 'reducedMotion'] as const).map((key) => <Check key={key} label={ui[key]} checked={v[key]} onChange={(on) => setSetting(key, on)} />)}
      </div>
    </div>
  );
}

function SaveForm() {
  const ui = t().save, [code, setCode] = useState(''), [out, setOut] = useState(''), [ask, setAsk] = useState<'' | 'import' | 'reset'>(''), [said, setSaid] = useState<'' | 'copied' | 'bad' | 'saved' | 'unsaved'>('');
  const copy = async () => {
    const text = exportSave();
    setOut(text);
    try { await navigator.clipboard.writeText(text); setSaid('copied'); } catch { setSaid(''); }
  };
  const bring = () => {
    if (ask !== 'import') { setAsk('import'); return; }
    setAsk('');
    const done = importSave(code);
    setSaid(done);
    // An unsaved game keeps its code on screen: it is the only copy.
    if (done === 'saved') { setCode(''); setOut(''); }
  };
  return (
    <div>
      <p class={saveFailed.value ? 'error' : 'fine'}>{saveFailed.value ? ui.failed : ui.auto}</p>
      <button type="button" class="buy wide" onClick={copy}>{said === 'copied' ? ui.exported : ui.export}</button>
      {out && <textarea readOnly aria-label={ui.exportField} value={out} onFocus={(e) => e.currentTarget.select()} />}
      <label style={{ display: 'block' }}><b>{ui.importField}</b>
        <textarea spellcheck={false} autocomplete="off" value={code} onInput={(e) => { setCode(e.currentTarget.value); setSaid(''); setAsk(''); }} />
      </label>
      {code.trim() && <button type="button" class={`buy wide${ask === 'import' ? ' seal' : ''}`} onClick={bring}>{ask === 'import' ? ui.importConfirm : ui.import}</button>}
      <p role="status" class={said === 'saved' ? 'tag' : 'error'}>{said === 'bad' ? ui.importBad : said === 'saved' ? ui.importOk : said === 'unsaved' ? ui.importUnsaved : ''}</p>
      <button type="button" class={`quiet${ask === 'reset' ? ' red' : ''}`} onBlur={() => ask === 'reset' && setAsk('')} onClick={() => (ask === 'reset' ? resetSave() : setAsk('reset'))}>
        {ask === 'reset' ? ui.resetConfirm : ui.reset}
      </button>
    </div>
  );
}

function StatsList() {
  const s = game(), l = lang.value, L = t().stat, x = s.stats;
  const rows: [string, string][] = [
    [L.earned, money(x.earned)], [L.minutes, span(x.minutes)], [L.visitors, num(Math.floor(x.visitors), l)], [L.cracks, num(Math.floor(x.cracks), l)],
    [L.taps, num(x.taps, l)], [L.inspectors, num(x.inspectors, l)], [L.longestRoute, t().stepsN(x.longestRoute)], [L.playSeconds, realTime(x.playSeconds)],
    [L.run, realTime(s.run.seconds)],
  ];
  if (x.reforms) rows.push([L.reforms, num(x.reforms, l)], [L.cerfaTotal, num(s.cerfaTotal, l)]);
  return <Figures rows={rows} />;
}

function Awards() {
  const s = game(), ids = Object.keys(ACHIEVEMENTS), won = s.achievements.length;
  return (
    <div>
      <p class="fine">{t().awardsCount(won, ids.length, won * 2)}</p>
      <ul class="awards">
        {[...ids].sort((a, b) => Number(s.achievements.includes(b)) - Number(s.achievements.includes(a))).map((id) => (
          <li key={id} class={s.achievements.includes(id) ? 'won' : undefined}><b>{content().achievements[id]?.name ?? id}</b>{content().achievements[id]?.how}</li>
        ))}
      </ul>
    </div>
  );
}

export function FilePanel() {
  const ui = t(), h = ui.fileSections;
  const [open, setOpen] = useState<string>('settings');
  const section = (id: keyof typeof h, body: () => JSX.Element) => (
    <details key={id} open={open === id}>
      <summary onClick={(e) => { e.preventDefault(); setOpen(open === id ? '' : id); }}>{h[id]}</summary>
      {open === id && body()}
    </details>
  );
  return (
    <>
      {seen('minutes') && game().run.route.length > 1 && <button type="button" class="buy ghost wide" onClick={() => share(routeShare())}>{ui.share.thisRoute}</button>}
      {section('settings', () => <SettingsForm />)}
      {section('awards', () => <Awards />)}
      {section('stats', () => <div><StatsList /></div>)}
      {section('save', () => <SaveForm />)}
      {section('credits', () => <div>{ui.credits.map((x) => <p key={x}>{x}</p>)}</div>)}
    </>
  );
}
