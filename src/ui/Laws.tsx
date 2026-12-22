/** Three cards at most. A law costs Cerfa and holds until the Big Bang. */
import { buyLaw, content, deny, game, lang, sfx, t } from '../app';
import { LAWS } from '../core/content';
import { lawCost, visibleLaws } from '../core/engine';
import { num } from '../core/format';

export function LawCards({ onVote }: { onVote?: () => void }) {
  const s = game(), ui = t(), l = lang.value;
  return (
    <ul class="cards">
      {visibleLaws(s).map((id) => {
        const text = content().laws[id], cost = lawCost(s, id), off = s.cerfa < cost, n = s.laws[id];
        return (
          <li key={id}>
            <button type="button" class="line law" aria-disabled={off} style={{ '--v': 0 }} onClick={() => { if (off || !buyLaw(id)) return deny(); sfx('stamp', 0.8); onVote?.(); }}>
              <span class="what"><b>{text.name}{LAWS[id].max > 1 && n > 0 && <i>{ui.level}&nbsp;{n}</i>}</b><span>{text.effect}</span><em>{text.flavor}</em></span>
              <span class="price"><b>{num(cost, l)} Cerfa</b></span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
