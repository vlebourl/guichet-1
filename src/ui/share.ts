/** What each shared picture says. The sentence is the same on the picture and in the message. */
import { content, game, lang, numbers, shot, span, t } from '../app';
import type { OfflineReport } from '../core/engine';
import { realTime } from '../core/format';
import { SITE, type Share, type Shot } from '../render/poster';

const make = (x: Omit<Share, 'lang' | 'dare' | 'text' | 'file'> & { note?: string; name: string }): Share => {
  const { note, name, ...rest } = x, { dare } = t().share;
  return { ...rest, lang: lang.value, dare, file: `guichet-1-${name}.png`, text: [`Guichet 1 · ${x.head}`, x.phrase, note, `${dare} https://${SITE}`].filter(Boolean).join('\n') };
};
const post = (chapter: number) => `${t().chapterNo(chapter + 1)} · ${content().chapters[chapter].name}`;
/** A sentence spells out what the figures of the game shorten. */
const UNIT = { fr: { M: 'millions', Md: 'milliards', k: 'mille' }, en: { M: 'million', B: 'billion', k: 'thousand' } } as Record<string, Record<string, string>>;
const spell = (text: string) => text.replace("'", '’').replace(/\u00a0(k|M|Md|B)(?= )/, (m, unit: string) => (UNIT[lang.value][unit] ? `\u00a0${UNIT[lang.value][unit]}` : m));
const time = (min: number) => spell(span(min));

/** Whole hours when they tell the two scores apart, minutes otherwise. */
function pair(a: number, b: number): [string, string] {
  const hours = Math.min(a, b) >= 120 && Math.floor(a / 60) !== Math.floor(b / 60), put = (n: number) => `${(hours ? Math.floor(n / 60) : Math.round(n)).toLocaleString(lang.value)}\u00a0${hours ? 'h' : 'min'}`;
  return [put(a), put(b)];
}
export function dailyShare(no: number, at: Shot, mine: number, minister: number, medal: number): Share {
  const ui = t(), [a, b] = pair(mine, minister);
  return make({
    name: `note-${no}`, shot: at, secret: true, sign: ui.share.dailySign(no), head: ui.dailyNo(no), stamp: ui.medals[medal],
    phrase: mine >= minister ? ui.share.dailyWon(a, b) : ui.share.daily(a, b), note: `${'■'.repeat(medal)}${'□'.repeat(4 - medal)} ${ui.medals[medal]}`,
  });
}
export function routeShare(): Share {
  const ui = t().share, d = numbers(), dead = d.main.crackAt >= 0;
  return make({ name: 'parcours', shot: shot(), head: post(game().chapter), stamp: dead ? ui.stampDead : ui.stampRoute, phrase: dead ? ui.routeDead(d.main.steps.length) : ui.route(time(d.main.minutes), d.main.steps.length) });
}
export function promotionShare(before: Shot, chapter: number): Share {
  return make({ name: `echelon-${chapter + 1}`, shot: before, head: post(before.chapter), stamp: t().share.stampPromoted, phrase: t().share.promotion(content().chapters[chapter].name, time(game().stats.minutes)) });
}
export function offlineShare(r: OfflineReport): Share {
  return make({ name: 'absence', shot: shot(), head: post(game().chapter), stamp: t().offStamp, phrase: t().share.offline(realTime(r.seconds).replace(/ h 00$/, ' h'), time(r.minutes)) });
}
/** After a reload the last plan is gone: the new, empty one makes a fair void. */
export function bigBangShare(before: Shot | undefined, age: string): Share {
  const at = before ?? shot(), u = game().universe;
  return make({ name: `univers-${u}`, shot: at, head: `${t().universe(u - 1)} · ${content().chapters[at.chapter].name}`, stamp: t().share.stampBang(u), phrase: t().share.bigbang(spell(age)) });
}
