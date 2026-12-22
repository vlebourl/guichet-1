import type { TargetedPointerEvent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { buzz, closeModal, content, game, lang, reform, sfx, t } from '../../app';
import { CHAPTERS } from '../../core/content';
import { canPromote, cerfaGain, quantaGain } from '../../core/engine';
import { num } from '../../core/format';
import type { DecreeId } from '../../core/types';
import { Check, Leaf, Stamp } from '../kit';
import { cerfaBonus, cerfaRise } from '../panels/Reform';

const FLOURISH = 'M22 58C34 18 46 14 44 40 42 66 30 70 40 52 52 32 62 40 60 54 58 66 72 56 78 44 84 34 88 48 84 56 92 40 104 38 100 54 112 30 124 40 116 56 134 28 150 44 138 58 160 46 190 50 226 38M30 72C90 62 150 64 214 60';

function Signature({ signed, onSign }: { signed: boolean; onSign: (on: boolean) => void }) {
  const ui = t(), [strokes, setStrokes] = useState<string[]>([]), [auto, setAuto] = useState(false), pen = useRef(0), drew = useRef(false);
  const at = (e: TargetedPointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return `${(e.clientX - r.left).toFixed(1)} ${(e.clientY - r.top).toFixed(1)}`;
  };
  const flourish = () => { setStrokes([]); setAuto(true); onSign(true); sfx('step'); };
  return (
    <>
      <button type="button" class="sign" aria-pressed={signed}
        onPointerDown={(e) => { drew.current = false; if (auto) return; e.currentTarget.setPointerCapture(e.pointerId); pen.current = 1; setStrokes([...strokes, `M${at(e)}`]); }}
        onPointerMove={(e) => { if (!pen.current) return; pen.current++; const p = at(e); setStrokes((all) => [...all.slice(0, -1), `${all[all.length - 1]}L${p}`]); }}
        onPointerUp={() => { drew.current = pen.current > 6; pen.current = 0; if (drew.current) { onSign(true); sfx('step'); } }}
        onPointerCancel={() => { pen.current = 0; }}
        onClick={() => { if (!signed && !drew.current) flourish(); drew.current = false; }}>
        <svg aria-hidden="true">
          {strokes.map((d, i) => <path key={i} d={d} />)}
          {auto && <path class="auto" pathLength={1} d={FLOURISH} />}
        </svg>
        {!strokes.length && !auto ? <span class="hint"><b>{ui.signHere}</b>{ui.signHow}</span> : <span class="sr">{ui.signed}</span>}
      </button>
      {signed && <button type="button" class="quiet" onClick={() => { drew.current = false; setStrokes([]); setAuto(false); onSign(false); }}>{ui.eraseSign}</button>}
    </>
  );
}

export function ReformForm() {
  const s = game(), ui = t(), all = content(), l = lang.value, last = s.chapter === CHAPTERS.length - 1;
  const promotable = canPromote(s), gain = cerfaGain(s), picks = 1 + s.constants.hasard, drafts = s.offer;
  const [promote, setPromote] = useState(promotable);
  const [decrees, setDecrees] = useState<DecreeId[] | null>(null);
  const [signed, setSigned] = useState(false), [error, setError] = useState(''), [stamped, setStamped] = useState(false);
  const bang = promote && last, title = bang ? ui.formBigbang : promote ? ui.formPromotion : ui.formReform, asks = !bang && drafts.length > 0;
  const toggle = (id: DecreeId) => {
    setError('');
    setDecrees((old) => {
      if (picks === 1) return [id];
      const now = old ?? [];
      return now.includes(id) ? now.filter((x) => x !== id) : [...now, id].slice(-picks);
    });
  };
  const wait = useRef(0);
  useEffect(() => () => clearTimeout(wait.current), []);
  const submit = () => {
    if (stamped) return;
    const missing = asks && !decrees ? ui.missingDecree : !signed ? ui.missingSign : '';
    setError(missing);
    if (missing) { sfx('deny'); return; }
    setStamped(true); sfx('stamp'); buzz(40);
    wait.current = window.setTimeout(() => { if (!reform(asks ? decrees : [], promote)) { setStamped(false); sfx('deny'); } }, game().settings.reducedMotion ? 250 : 800);
  };
  const foot = (
    <>
      {stamped ? <div class="struck"><Stamp text={ui.approved} sub={ui.appName} slam /></div> : null}
      <p class="error" role="alert">{error}</p>
      <div class="signing">
        <button type="button" class="buy ghost" disabled={stamped} onClick={closeModal}>{ui.cancel}</button>
        <button type="button" class="buy seal" disabled={stamped} onClick={submit}>{ui.submit}</button>
      </div>
    </>
  );
  return (
    <Leaf title={title} foot={foot} onClose={() => !stamped && closeModal()}>
      {/* Once stamped, nothing can be changed or cancelled any more. */}
      <div class={`stack${stamped ? ' shake' : ''}`} inert={stamped}>
        {promotable && gain > 0 && (
          <fieldset class="box frame">
            <h3>{ui.boxObject}</h3>
            <Check type="radio" name="object" label={last ? ui.optBigbang : ui.optPromotion} sub={last ? ui.optBigbangSub : `${all.chapters[s.chapter + 1].name}, ${all.chapters[s.chapter + 1].place}`} checked={promote} onChange={() => setPromote(true)} />
            <Check type="radio" name="object" label={ui.optReform} sub={ui.optReformSub} checked={!promote} onChange={() => setPromote(false)} />
          </fieldset>
        )}
        <section class="box frame">
          <h3>{ui.loses}</h3><p>{bang ? ui.bigbangLoses : ui.reformLoses}</p>
          <h3>{ui.gains}</h3>
          {bang ? <p>{ui.bigbangGains(num(quantaGain(s), l))}</p> : <><p class="big">{num(gain, l)} Cerfa</p><p>{ui.cerfaBonusNext(cerfaBonus(s.cerfaTotal), cerfaRise(s.cerfaTotal, gain))}</p>{!s.stats.reforms && <p>{ui.bulkPerk}</p>}</>}
        </section>
        {asks && (
          <fieldset class="box frame">
            <h3>{ui.boxDecree(picks)}</h3>
            {drafts.map((id) => <Check key={id} type={picks === 1 ? 'radio' : 'checkbox'} name="decree" label={all.decrees[id].name} sub={all.decrees[id].effect} checked={!!decrees?.includes(id)} onChange={() => toggle(id)} />)}
            <Check type={picks === 1 ? 'radio' : 'checkbox'} name="decree" label={ui.noDecree} sub={ui.noDecreeSub} checked={decrees?.length === 0} onChange={() => { setError(''); setDecrees([]); }} />
          </fieldset>
        )}
        <section class="box frame"><h3>{ui.boxSign}</h3><Signature signed={signed} onSign={(on) => { setSigned(on); setError(''); }} /></section>
      </div>
    </Leaf>
  );
}
