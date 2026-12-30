import { ease, motionValues, prefersReducedMotion } from '../design/tokens';

/** Eases new content into a surface that is already open: a short fade, from the side it belongs to or from below. */
export function swapIn(el: Element | null, from: 'left' | 'right' | 'below' = 'below'): void {
  if (!el?.animate) return;
  const d = motionValues.enterOffsetLg;
  const start = from === 'below' ? `translateY(${motionValues.enterOffsetSm}px)` : `translateX(${from === 'left' ? -d : d}px)`;
  el.animate([{ opacity: 0, transform: prefersReducedMotion() ? 'none' : start }, { opacity: 1, transform: 'none' }], { duration: motionValues.swapMs, easing: ease.out });
}
