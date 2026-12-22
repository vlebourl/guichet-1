import { useEffect, useRef } from 'preact/hooks';
import { attachBoard, t } from '../app';

/** The canvas never re-renders: the board owns it. */
export function Plan() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => attachBoard(ref.current!), []);
  return <div class="plan"><canvas ref={ref} role="img" aria-label={t().planLabel} /></div>;
}
