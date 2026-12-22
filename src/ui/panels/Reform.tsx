import type { ComponentChildren } from 'preact';
import { buyLaw, content, game, lang, money, openForm, t } from '../../app';
import { CHAPTERS, LAWS, LAW_IDS } from '../../core/content';
import { canPromote, canReform, cerfaGain, extraRuleOf, goalOf, lawCost, quantaGain, reformMin } from '../../core/engine';
import { duration, num } from '../../core/format';
import { Bar, Buy } from '../kit';
import { Constants } from './Constants';

function Post() {
  const s = game(), ui = t(), c = content().chapters[s.chapter], extra = extraRuleOf(s.universe, CHAPTERS[s.chapter].rule);
  return (
    <section class="box frame">
      <p class="fine">{ui.post} · {ui.chapterNo(s.chapter + 1)}{s.universe > 1 && ` · ${ui.universe(s.universe)}`}</p>
      <h3 style={{ fontSize: '20px' }}>{c.name}</h3>
      <p>{c.place}</p>
      <p><b>{ui.rule}</b> · {CHAPTERS[s.chapter].rule === 'aucune' ? ui.noRule : c.rule}</p>
      {extra && <p><b>{ui.foreignRule}</b> · {content().foreignRules[extra].name}. {content().foreignRules[extra].rule}</p>}
      <p><b>{ui.decreeNow}</b> · {s.run.decrees.length
        ? s.run.decrees.map((d) => `${content().decrees[d].name} (${content().decrees[d].effect})`).join(' ; ') : ui.noDecree}</p>
    </section>
  );
}

function Layer({ no, name, loses, gains, cond, value, next, children }: {
  no: number; name: string; loses: string; gains: string; cond: string; value: number; next: boolean; children?: ComponentChildren;
}) {
  const ui = t();
  return (
    <li class="box layer frame">
      <p class="no"><span>{ui.layerNo(no)}</span>{next && <span class="tag">{ui.layerNext}</span>}</p>
      <h3>{name}</h3>
      <dl>
        <div><dt>{ui.loses}</dt><dd>{loses}</dd></div>
        <div><dt>{ui.gains}</dt><dd>{gains}</dd></div>
        <div><dt>{ui.condition}</dt><dd>{cond}{value >= 1 && <b class="red"> ({ui.met})</b>}</dd></div>
      </dl>
      <Bar value={value} label={`${name}, ${ui.condition}`} />
      {children}
    </li>
  );
}
function Redacted({ no }: { no: number }) {
  const ui = t();
  return (
    <li class="redacted">
      <p class="fine">{ui.layerNo(no)}</p>
      <i class="strip" aria-hidden="true" />
      <b>{ui.adminOnly}</b>
      <p>{ui.later}</p>
    </li>
  );
}
/** Seven numbered boxes: how far, and how much further. */
function Ladder() {
  const s = game(), ui = t(), all = s.universe > 1;
  return (
    <>
      <ol class="ladder" aria-label={ui.ladder}>
        {CHAPTERS.map((c) => {
          const kind = c.id < s.chapter ? 'past' : c.id === s.chapter ? 'here' : c.id === s.chapter + 1 || all ? 'soon' : 'secret';
          const said = { past: ui.ladderDone, here: ui.ladderHere, soon: ui.ladderNext, secret: ui.adminOnly }[kind];
          return <li key={c.id} class={kind}>{c.id + 1}<span class="sr"> {said}</span></li>;
        })}
      </ol>
    </>
  );
}

function Layers() {
  const s = game(), ui = t(), l = lang.value, last = s.chapter === CHAPTERS.length - 1, part = s.chapterMinutes / goalOf(s);
  const reformed = s.stats.reforms > 0, moved = s.chapter > 0 || s.universe > 1;
  const gain = cerfaGain(s), upcoming = content().chapters[s.chapter + 1];
  const next = !reformed && part < 1 ? 1 : last ? 3 : 2;
  const signing = (label: string) => <div style={{ marginTop: '8px' }}><Buy seal wide label={label} onBuy={openForm} /></div>;
  return (
    <section>
      <h3 style={{ fontSize: '18px' }}>{ui.layers}</h3>
      <p class="fine">{ui.layersIntro}</p>
      <ol class="stack" style={{ marginTop: '8px' }}>
        <Layer no={1} name={ui.reform} loses={ui.reformLoses} gains={ui.reformGains} cond={ui.reformCond(money(reformMin(s)))} value={s.run.earned / reformMin(s)} next={next === 1}>
          {gain > 0 && <><p style={{ marginTop: '6px' }}><b>{ui.reformGain(num(gain, l))}</b></p>{!canPromote(s) && signing(ui.fillReform)}</>}
        </Layer>
        {reformed || moved || part >= 0.1 ? (
          <Layer no={2} name={upcoming ? `${ui.promotion} : ${upcoming.name}`.replace(' :', l === 'fr' ? '\u00a0:' : ':') : ui.promotion} loses={ui.promotionLoses} gains={ui.promotionGains}
            cond={ui.promotionCond(duration(goalOf(s), l))} value={last ? 1 : part} next={next === 2}>
            <Ladder />
            {!last && canPromote(s) && signing(ui.fillPromotion)}
          </Layer>
        ) : <Redacted no={2} />}
        {last || s.universe > 1 ? (
          <Layer no={3} name={ui.bigbang} loses={ui.bigbangLoses} gains={ui.bigbangGains(num(quantaGain(s), l))}
            cond={ui.bigbangCond(content().chapters[CHAPTERS.length - 1].place)} value={last ? part : 0} next={next === 3}>
            {last && canPromote(s) && signing(ui.formBigbang)}
          </Layer>
        ) : <Redacted no={3} />}
      </ol>
    </section>
  );
}

function Laws() {
  const s = game(), ui = t();
  if (!s.cerfaTotal && !LAW_IDS.some((id) => s.laws[id])) return null;
  return (
    <section>
      <h3 style={{ fontSize: '18px' }}>{ui.laws}</h3>
      <p class="fine">{ui.lawsIntro} <b class="red">{ui.cerfaStock(num(s.cerfa, lang.value))}</b></p>
      <ul class="stack" style={{ marginTop: '8px' }}>
        {LAW_IDS.filter((id) => LAWS[id].chapter <= s.chapter || s.universe > 1).map((id) => {
          const n = s.laws[id], def = LAWS[id], text = content().laws[id], cost = lawCost(s, id);
          return (
            <li key={id} class="item plain frame">
              <div class="top"><h3>{text.name}</h3><span class="lvl">{def.max > 1 ? `${n}/${def.max}` : ''}</span><p class="what">{text.effect}</p></div>
              <p class="flavor" style={{ marginTop: '4px' }}>{text.flavor}</p>
              {n >= def.max ? <p class="tag">{def.max > 1 ? ui.enacted : ui.voted}</p>
                : <div class="buys"><Buy say={text.name} label={ui.vote} price={`${num(cost, lang.value)} Cerfa`} off={s.cerfa < cost} onBuy={() => buyLaw(id)} /></div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function ReformPanel() {
  const s = game(), ready = canReform(s);
  return (
    <>
      {!ready && <Post />}
      <Layers />
      {ready && <Post />}
      <Laws />
      {s.universe > 1 && <section><h3 style={{ fontSize: '18px' }}>{t().constants}</h3><Constants /></section>}
    </>
  );
}
