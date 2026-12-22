/** Preview of the picture, then the shortest way out of the game: the phone's own sheet, or a file and a copied message. */
import { useEffect, useState } from 'preact/hooks';
import { sfx, share as show, t } from '../app';
import { drawPoster, POSTER_H, POSTER_W, type Share } from '../render/poster';
import { Leaf } from './kit';

type Said = '' | 'saved' | 'savedOnly' | 'copied' | 'failed';
const copy = (text: string) => navigator.clipboard.writeText(text).then(() => true, () => false);

export function ShareLeaf({ share: x }: { share: Share }) {
  const ui = t().share, [picture, setPicture] = useState<{ file: File; src: string } | null>(null), [said, setSaid] = useState<Said>('');
  useEffect(() => {
    let gone = false;
    const later = (say: () => void) => { if (!gone) say(); };
    drawPoster(x).then((cv) => cv.toBlob((blob) => later(() => {
      if (blob) setPicture({ file: new File([blob], x.file, { type: 'image/png' }), src: cv.toDataURL('image/png') }); else setSaid('failed');
    }), 'image/png')).catch(() => later(() => setSaid('failed')));
    return () => { gone = true; };
  }, []);
  const files = picture && { files: [picture.file], text: x.text }, sends = !!files && !!navigator.canShare?.(files);
  const save = async () => {
    if (!picture) return;
    const a = document.createElement('a');
    a.href = picture.src; a.download = x.file; a.click();
    setSaid((await copy(x.text)) ? 'saved' : 'savedOnly'); sfx('stamp', 0.6);
  };
  const send = async () => {
    try { await navigator.share(files!); sfx('stamp', 0.6); } catch (e) { if ((e as Error).name !== 'AbortError') await save(); }
  };
  const write = async () => setSaid((await copy(x.text)) ? 'copied' : 'failed');
  const close = () => show(null);
  const foot = (
    <>
      <p class="fine said" role="status">{said ? ui[said] : ''}</p>
      <div class="signing">
        <button type="button" class="buy ghost" onClick={close}>{t().close}</button>
        <button type="button" class="buy ghost" onClick={write}>{ui.copy}</button>
        {sends && <button type="button" class="buy ghost" onClick={save}>{ui.save}</button>}
        <button type="button" class="buy seal" aria-disabled={!picture} onClick={sends ? send : save}>{sends ? ui.button : ui.save}</button>
      </div>
    </>
  );
  return (
    <Leaf title={ui.title} no={x.head} foot={foot} onClose={close}>
      <div class="picture">{picture ? <img src={picture.src} width={POSTER_W} height={POSTER_H} alt={x.phrase} /> : <p class="fine">{ui.drawing}</p>}</div>
    </Leaf>
  );
}
