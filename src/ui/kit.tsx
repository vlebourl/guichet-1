/** Small pieces of printed form shared by every panel. */
import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef } from 'preact/hooks';
import { deny, t, type Toast } from '../app';

/** A purchase button. It keeps the focus when it becomes unaffordable, hence aria-disabled. */
export function Buy({ label, price, off, onBuy, seal, wide, say }: { label: string; price?: string; off?: boolean; onBuy: () => void; seal?: boolean; wide?: boolean; say?: string }) {
  return (
    <button type="button" class={`buy${seal ? ' seal' : ''}${wide ? ' wide' : ''}`} aria-disabled={off ? 'true' : 'false'}
      aria-label={say && `${say}, ${label}${price ? `, ${price}` : ''}`} onClick={off ? deny : onBuy}>
      {label}{price !== undefined && <b>{price}</b>}
    </button>
  );
}
export function Stamp({ text, sub, slam, tilt }: { text: string; sub?: string; slam?: boolean; tilt?: number }) {
  return (
    <span class={`stamp${slam ? ' slam' : ''}`} style={tilt === undefined ? undefined : { rotate: `${tilt}deg` }}>
      {text}{sub && <small>{sub}</small>}
    </span>
  );
}
/** Award, on its own bit of paper. */
export const FloatingStamp = ({ toast: x }: { toast: Toast }) => <Stamp text={x.text ?? x.title} sub={x.text && x.title} slam />;
/** Full and red when something is waiting for a signature, unless told to stay `quiet`. */
export function Bar({ value, label, quiet }: { value: number; label: string; quiet?: boolean }) {
  const v = Math.max(0, Math.min(100, value * 100));
  return (
    <div class="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(v)}
      data-full={v >= 100 && !quiet} style={{ '--v': v.toFixed(2) }}><i /></div>
  );
}
export function Figures({ rows }: { rows: [label: string, value: string, bad?: boolean][] }) {
  return (
    <dl class="figs">
      {rows.map(([label, value, bad]) => (
        <div key={label}><dt>{label}</dt><i aria-hidden="true" /><dd class={bad ? 'red' : undefined}>{value}</dd></div>
      ))}
    </dl>
  );
}
export function Check({ label, sub, checked, onChange, type = 'checkbox', name, disabled }: {
  label: string; sub?: string; checked: boolean; onChange: (on: boolean) => void; type?: 'checkbox' | 'radio'; name?: string; disabled?: boolean;
}) {
  return (
    <label class="choice">
      <input type={type} name={name} checked={checked} disabled={disabled} onChange={(e) => onChange(e.currentTarget.checked)} />
      <span><b>{label}</b>{sub && <span>{sub}</span>}</span>
    </label>
  );
}
/** Modal sheet of paper. Native dialog: focus trap and Escape come with it. The text scrolls, the main button at the foot never leaves the screen. */
export function Leaf({ title, children, foot, onClose, no }: { title: string; children: ComponentChildren; foot?: ComponentChildren; onClose?: () => void; no?: string }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => {
    const d = ref.current!, back = document.activeElement as HTMLElement | null;
    d.showModal();
    d.querySelector<HTMLElement>('h2')?.focus();
    return () => { d.close(); back?.focus?.(); };
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose?.(); }}>
      <div class="leaf frame">
        <div class="page">
          <div class="letterhead"><span>{no ?? t().formNo}</span><span>{t().appName}</span></div>
          <h2 id={id} tabIndex={-1} style={{ outline: 'none' }}>{title}</h2>
          {children}
        </div>
        {foot && <div class="foot">{foot}</div>}
      </div>
    </dialog>
  );
}
