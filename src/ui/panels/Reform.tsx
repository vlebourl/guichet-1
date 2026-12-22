import { content, game, lang, money, openForm, span, t } from '../../app';
import { CHAPTERS, LAWS, LAW_IDS } from '../../core/content';
import { canPromote, canReform, cerfaGain, extraRuleOf, goalOf, quantaGain, reformMin, visibleLaws } from '../../core/engine';
import { num } from '../../core/format';
import { Bar, Buy, Figures } from '../kit';
import { LawCards } from '../Laws';
import { Constants } from './Constants';

/** Every Cerfa ever received raises the fees, up to the tenth, whether it is spent or not. */
export const cerfaBonus = (total: number) => 50 * Math.min(10, total);
/** How much more a visitor pays after `gain` more Cerfa, in percent of today's price. */
export const cerfaRise = (total: number, gain: number) => Math.round(((100 + cerfaBonus(total + gain)) / (100 + cerfaBonus(total)) - 1) * 100);
/** Reforms to sign before anybody thinks of promoting you. */
const TRIAL = 3;

function Post() {
  const s = game(), ui = t(), c = content().chapters[s.chapter], rule = CHAPTERS[s.chapter].rule, extra = extraRuleOf(s.universe, rule);
  return (
    <section class="box frame">
      <p class="fine">{ui.chapterNo(s.chapter + 1)}{s.universe > 1 && ` · ${ui.universe(s.universe)}`}</p>
      <h3 class="title">{c.name}</h3>
      <p>{c.place}</p>
      {rule !== 'aucune' && <p>{c.rule}</p>}
      {extra && <p><b>{content().foreignRules[extra].name}</b>. {content().foreignRules[extra].rule}</p>}
      {s.run.decrees.map((d) => <p key={d}><b>{content().decrees[d].name}</b>. {content().decrees[d].effect}</p>)}
    </section>
  );
}
/** Seven numbered boxes: how far, and how much further. */
function Ladder() {
  const s = game(), ui = t(), all = s.universe > 1;
  return (
    <ol class="ladder" aria-label={ui.ladder}>
      {CHAPTERS.map((c) => {
        const kind = c.id < s.chapter ? 'past' : c.id === s.chapter ? 'here' : c.id === s.chapter + 1 || all ? 'soon' : 'secret';
        const said = { past: ui.ladderDone, here: ui.ladderHere, soon: ui.ladderNext, secret: ui.adminOnly }[kind];
        return <li key={c.id} class={kind}>{c.id + 1}<span class="sr"> {said}</span></li>;
      })}
    </ol>
  );
}
function Steps() {
  const s = game(), ui = t(), l = lang.value, last = s.chapter === CHAPTERS.length - 1, part = s.chapterMinutes / goalOf(s), gain = cerfaGain(s), trial = TRIAL - s.stats.reforms;
  const next = content().chapters[s.chapter + 1];
  return (
    <>
      <section class="box frame">
        <h3 class="title">{ui.reform}</h3>
        <p>{ui.reformGains}</p>
        <Bar value={s.run.earned / reformMin(s)} label={ui.reform} />
        <p class="fine">{gain > 0 ? <b class="red">{ui.reformGain(num(gain, l))}</b> : ui.reformCond(money(reformMin(s)))}</p>
      </section>
      <section class="box frame">
        <h3 class="title">{last ? ui.bigbang : ui.promotion}</h3>
        <p>{last ? ui.bigbangGains(num(quantaGain(s), l)) : ui.promotionGains(next.name)}</p>
        {trial > 0 ? <p class="fine">{ui.promotionTrial(trial)}</p> : <><Bar value={part} label={last ? ui.bigbang : ui.promotion} /><p class="fine">{ui.promotionCond(span(goalOf(s)))}</p></>}
        <Ladder />
      </section>
    </>
  );
}
function Laws() {
  const s = game(), ui = t(), voted = LAW_IDS.filter((id) => s.laws[id]);
  return (
    <section>
      <h3 class="title">{ui.laws} <b class="red">{ui.cerfaStock(num(s.cerfa, lang.value))}</b></h3>
      <p class="fine">{ui.cerfaBonus(cerfaBonus(s.cerfaTotal))}</p>
      {visibleLaws(s).length > 0 ? <LawCards /> : s.stats.reforms === 1 && <p class="fine">{ui.lawsLater}</p>}
      {voted.length > 0 && <Figures rows={voted.map((id) => [content().laws[id].name, LAWS[id].max > 1 ? `${ui.level}\u00a0${s.laws[id]}` : ui.voted])} />}
    </section>
  );
}

export function ReformPanel() {
  const s = game(), ui = t(), ready = canReform(s), sign = !canPromote(s) ? ui.fillReform : s.chapter === CHAPTERS.length - 1 ? ui.formBigbang : ui.fillPromotion;
  return (
    <>
      <Laws />
      <Steps />
      <Post />
      {s.universe > 1 && <section><h3 class="title">{ui.constants}</h3><Constants /></section>}
      {ready && <div class="dock"><Buy seal wide label={sign} onBuy={openForm} /></div>}
    </>
  );
}
