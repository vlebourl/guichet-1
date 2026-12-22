import { buyLevels, chooseRoom, content, game, inspected, lang, money, numbers, quoteLevels, seen, sell, sfx, t } from '../../app';
import { ROOMS, ROOM_IDS } from '../../core/content';
import { chapterOf, countRoom, isFree, levelCost, levelMul, roomCost, roomUnlocked } from '../../core/engine';
import { duration, num } from '../../core/format';
import type { RoomId } from '../../core/types';
import { Buy, Figures } from '../kit';
import { RoomIcon } from '../RoomIcon';

function Levels({ id }: { id: RoomId }) {
  const s = game(), ui = t(), one = levelCost(s, id), many = quoteLevels(id), name = content().rooms[id].name;
  return (
    <>
      <Buy say={name} label={ui.improve} price={money(one)} off={s.run.money < one} onBuy={() => buyLevels(id)} />
      <Buy say={name} label={ui.improveMax(many.count)} price={many.count ? money(many.cost) : '—'} off={!many.count} onBuy={() => buyLevels(id, many.count)} />
    </>
  );
}

function Sheet({ tile }: { tile: number }) {
  const s = game(), d = numbers(), ui = t(), id = s.run.grid[tile]!.room, def = ROOMS[id], text = content().rooms[id], l = lang.value;
  const stops = d.main.steps.filter((x) => x.tile === tile), pay = stops.reduce((a, x) => a + x.pay, 0);
  const minutes = def.minutes * d.ctx.timeMul, F = ui.fig;
  const rows: [string, string, boolean?][] = [];
  if (!def.passive) rows.push([F.visits, stops.length ? num(stops.length, l) : F.notOnRoute], [F.pay, money(pay)]);
  if (def.fee) rows.push([F.fee, money(def.fee * levelMul(s.run.levels[id]) * d.ctx.feeMul)]);
  if (def.thick || def.thickMul > 1) rows.push([F.thick, def.thickMul > 1 ? `×${num(1 + (def.thickMul - 1) * (id === 'photocopieuse' ? d.ctx.photoMul : 1), l)}` : `+${num(def.thick * 100, l)}${l === 'fr' ? '\u00a0' : ''}%`]);
  if (def.annoy) rows.push([def.annoy < 0 ? F.calm : F.annoy, num(Math.abs(def.annoy) * (def.annoy < 0 ? (id === 'cafe' ? d.ctx.cafeBoost : 1) : d.ctx.annoyMul), l)]);
  if (minutes) rows.push([F.minutes, duration(minutes, l)]);
  return (
    <>
      <button type="button" class="quiet" onClick={() => { inspected.value = null; }}>{ui.back}</button>
      <article class="item frame">
        <div class="top">
          <RoomIcon id={id} />
          <h3>{text.name}</h3>
          <span class="lvl">{def.fee ? `${ui.level} ${s.run.levels[id]}` : ''}</span>
          <p class="what">{text.effect}</p>
        </div>
        <p class="flavor" style={{ marginTop: '8px' }}>{text.flavor}</p>
      </article>
      {stops.some((x) => x.note === 'refused') && <p class="tag">{F.refused}</p>}
      {d.bottleneck === tile && <p class="tag">{F.slow}</p>}
      <section class="box frame"><h3>{ui.figures}</h3><Figures rows={rows} /></section>
      {def.fee > 0 && <div><div class="buys"><Levels id={id} /></div><p class="fine" style={{ marginTop: '6px' }}>{ui.allLevels}</p></div>}
      <p class="fine">{ui.moveHint}</p>
      <button type="button" class="quiet red" onClick={() => { if (sell(tile)) sfx('remove'); }}>{ui.demolish(money(refund(id)))}</button>
    </>
  );
}
/** Selling refunds the price of the last one bought: the cost with one room fewer. */
function refund(id: RoomId): number {
  const s = game(), grid = [...s.run.grid], at = grid.findIndex((x) => x?.room === id);
  grid[at] = null;
  return roomCost({ ...s, run: { ...s.run, grid } }, id);
}

function Card({ id }: { id: RoomId }) {
  const s = game(), ui = t(), text = content().rooms[id], n = countRoom(s, id), cost = roomCost(s, id), full = !s.run.grid.some((_, i) => isFree(s, i));
  return (
    <li class="item frame">
      <div class="top">
        <RoomIcon id={id} />
        <h3>{text.name}</h3>
        <span class="lvl">{ROOMS[id].fee && n ? `${ui.level} ${s.run.levels[id]}` : ''}</span>
        <p class="what">{text.effect}</p>
      </div>
      <p class="fine" style={{ marginTop: '4px' }}>{ui.owned(n)}{ROOMS[id].passive ? ` · ${ui.notRoutable}` : ''}</p>
      <div class="buys">
        <Buy seal say={text.name} label={ui.build} price={money(cost)} off={s.run.money < cost || full} onBuy={() => chooseRoom(id)} />
        {n > 0 && ROOMS[id].fee > 0 && <Levels id={id} />}
      </div>
    </li>
  );
}

export function RoomsPanel() {
  const s = game(), ui = t(), tile = inspected.value;
  if (tile !== null && s.run.grid[tile]) return <Sheet tile={tile} />;
  const open = ROOM_IDS.filter((id) => roomUnlocked(s, id));
  const next = open.find((id) => !seen(`room.${id}`));
  return (
    <>
      <p class="fine">{s.run.grid.some((_, i) => isFree(s, i)) ? ui.roomsIntro : ui.noTile}</p>
      <ul class="stack">
        {open.filter((id) => seen(`room.${id}`)).map((id) => <Card key={id} id={id} />)}
        {next && <li class="teaser"><b>{ui.nextRoom}</b>{ui.nextRoomAt(money(ROOMS[next].cost * chapterOf(s).costMul * 0.3))}</li>}
      </ul>
    </>
  );
}
