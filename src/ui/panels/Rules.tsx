import { buyUpgrades, content, game, money, quoteUpgrades, seen, t } from '../../app';
import { UPGRADES, UPGRADE_IDS } from '../../core/content';
import { upgradeCost } from '../../core/engine';
import { Buy } from '../kit';

export function RulesPanel() {
  const s = game(), ui = t();
  return (
    <>
      <p class="fine">{ui.rulesIntro}</p>
      <ul class="stack">
        {UPGRADE_IDS.filter((id) => seen(`up.${id}`) && UPGRADES[id].chapter <= s.chapter).map((id) => {
          const text = content().upgrades[id], n = s.run.upgrades[id], cost = upgradeCost(s, id), many = quoteUpgrades(id);
          return (
            <li key={id} class="item plain frame">
              <div class="top"><h3>{text.name}</h3><span class="lvl">{ui.level} {n}</span><p class="what">{text.effect}</p></div>
              <p class="flavor" style={{ marginTop: '4px' }}>{text.flavor}</p>
              {n >= UPGRADES[id].max ? <p class="tag">{ui.maxed}</p> : (
                <div class="buys">
                  <Buy say={text.name} label={ui.improve} price={money(cost)} off={s.run.money < cost} onBuy={() => buyUpgrades(id)} />
                  <Buy say={text.name} label={ui.improveMax(many.count)} price={many.count ? money(many.cost) : '—'} off={!many.count} onBuy={() => buyUpgrades(id, many.count)} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
