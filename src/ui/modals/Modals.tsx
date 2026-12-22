import { useState } from 'preact/hooks';
import { closeModal, content, game, lang, modals, money, t } from '../../app';
import { CHAPTERS } from '../../core/content';
import { OFFLINE_RATE, extraRuleOf, goalOf, type OfflineReport } from '../../core/engine';
import { duration, num, realTime } from '../../core/format';
import { Figures, Leaf, Stamp } from '../kit';
import { Constants } from '../panels/Constants';
import { ReformForm } from './ReformForm';

const Done = ({ label, onClick }: { label: string; onClick: () => void }) => <button type="button" class="buy wide" onClick={onClick}>{label}</button>;

function Offline({ report: r }: { report: OfflineReport }) {
  const ui = t(), l = lang.value;
  return (
    <Leaf title={ui.offTitle} onClose={closeModal}>
      <p class="prose">{ui.offBody(realTime(r.seconds))}</p>
      <section class="box frame">
        <Figures rows={[[ui.offMoney, `+${money(r.money)}`], [ui.offTime, duration(r.minutes, l)], [ui.offVisitors, num(Math.floor(r.visitors), l)]]} />
      </section>
      <p class="fine">{ui.offRate(Math.round(OFFLINE_RATE * 100))}</p>
      {r.counted < r.seconds - 1 && <p class="fine">{ui.offCapped(realTime(r.counted))}</p>}
      <div class="stampline"><Stamp text={ui.offStamp} slam /></div>
      <Done label={ui.offClose} onClick={closeModal} />
    </Leaf>
  );
}

function Chapter({ chapter, left }: { chapter: number; left?: number }) {
  const s = game(), ui = t(), all = content(), c = all.chapters[chapter], rule = CHAPTERS[chapter].rule, extra = extraRuleOf(s.universe, rule);
  const promoted = left === undefined ? '' : all.chapters[left].promoted;
  return (
    <Leaf title={c.name} no={ui.appointed} onClose={closeModal}>
      <p><b>{c.place}</b> · {s.universe > 1 ? `${ui.universe(s.universe)} · ` : ''}{ui.chapterNo(chapter + 1)}</p>
      {promoted && <p class="prose">{promoted}</p>}
      <p class="prose">{c.intro}</p>
      {rule !== 'aucune' && <section class="box frame"><h3>{ui.rule}</h3><p>{c.rule}</p></section>}
      {extra && <section class="box frame"><h3>{ui.foreignRule}</h3><p><b class="red">{all.foreignRules[extra].name}</b>. {all.foreignRules[extra].rule}</p></section>}
      <div class="stampline"><Stamp text={ui.approved} slam /></div>
      <Done label={ui.takeOffice} onClick={closeModal} />
    </Leaf>
  );
}

function Ending() {
  const ui = t(), cards = [content().chapters[CHAPTERS.length - 1].promoted, ...content().ending], [i, setI] = useState(0), last = i >= cards.length - 1;
  // The texts quote the age of the first universe; later ones have wasted more.
  const age = duration(goalOf({ ...game(), universe: game().universe - 1, chapter: CHAPTERS.length - 1 }), lang.value);
  const card = cards[i].replace(/13,8 milliards d’années|13\.8 billion years/, (m) => (game().universe > 2 ? age.replace("'", '’') : m));
  const next = () => (last ? closeModal() : setI(i + 1));
  return (
    <Leaf title={ui.endingTitle} no={ui.pieceOf(i + 1, cards.length)}>
      <p class="prose" key={i} style={{ minHeight: '190px', fontSize: '19px' }} role="status">{card}</p>
      <Done label={last ? ui.endingLast(game().universe) : ui.endingNext} onClick={next} />
    </Leaf>
  );
}

function ConstantsLeaf() {
  const ui = t();
  return (
    <Leaf title={ui.constants} no={ui.universe(game().universe)} onClose={closeModal}>
      <p class="prose">{ui.constantsIntro}</p>
      <Constants />
      <Done label={ui.openUniverse} onClick={closeModal} />
    </Leaf>
  );
}

export function Modals() {
  const m = modals.value[0];
  if (!m) return null;
  if (m.kind === 'offline') return <Offline key="offline" report={m.report} />;
  if (m.kind === 'chapter') return <Chapter key="chapter" chapter={m.chapter === 'current' ? game().chapter : m.chapter} left={m.left} />;
  if (m.kind === 'ending') return <Ending key="ending" />;
  if (m.kind === 'constants') return <ConstantsLeaf key="constants" />;
  return <ReformForm key="form" />;
}
