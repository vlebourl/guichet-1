import { useLayoutEffect, useRef } from 'preact/hooks';
import { game, lang } from '../app';
import type { RoomId } from '../core/types';
import { DARK, LIGHT } from '../render/ink';
import { RoomArt } from '../render/rooms';

/** Below 34 the room art leaves its name out: the line already prints it. */
const SIDE = 33, SHOWN = 48;
const arts = new Map<string, RoomArt>();

/** The same drawing as on the plan, at rest. */
export function RoomIcon({ id }: { id: RoomId }) {
  const ref = useRef<HTMLCanvasElement>(null), { dark } = game().settings, fr = lang.value === 'fr';
  useLayoutEffect(() => {
    const key = `${dark}${fr}`, dpr = (SHOWN / SIDE) * Math.min(3, devicePixelRatio || 1);
    let art = arts.get(key);
    if (!art) arts.set(key, art = new RoomArt(dark ? DARK : LIGHT, SIDE, dpr, 1.1, fr, false));
    const cv = ref.current!, sprite = art.sprites(id)[0], c = cv.getContext('2d')!;
    cv.width = sprite.width; cv.height = sprite.height;
    c.drawImage(sprite, 0, 0);
    const pad = (sprite.width / dpr - SIDE) / 2;
    c.scale(dpr, dpr);
    art.live(c, id, pad, pad, 0.6, 0);
  }, [id, dark, fr]);
  return <canvas ref={ref} class="icon" aria-hidden="true" />;
}
