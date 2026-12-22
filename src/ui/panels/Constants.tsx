import { buyConstant, content, game, lang, t } from '../../app';
import { CONSTANTS, CONSTANT_IDS } from '../../core/content';
import { constantCost } from '../../core/engine';
import { num } from '../../core/format';
import { Buy } from '../kit';

export function Constants() {
  const s = game(), ui = t(), l = lang.value;
  return (
    <section>
      <h3 class="big" style={{ fontSize: '20px' }}>{ui.quantaStock(num(s.quanta, l))}</h3>
      <ul class="stack" style={{ marginTop: '8px' }}>
        {CONSTANT_IDS.map((id) => {
          const n = s.constants[id], def = CONSTANTS[id], text = content().constants[id], cost = constantCost(s, id);
          return (
            <li key={id} class="item plain frame">
              <div class="top"><h3>{text.name}</h3><span class="lvl">{ui.level} {def.max === Infinity ? num(n, l) : `${n}/${def.max}`}</span><p class="what">{text.effect}</p></div>
              <p class="flavor" style={{ marginTop: '4px' }}>{text.flavor}{def.max === Infinity && ` (${ui.endless})`}</p>
              {n >= def.max ? <p class="tag">{ui.constantMax}</p>
                : <div class="buys"><Buy say={text.name} label={ui.adjust} price={`${num(cost, l)} q`} off={s.quanta < cost} onBuy={() => buyConstant(id)} /></div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
