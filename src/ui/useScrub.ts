import { useRef, type MouseEvent, type PointerEvent } from 'react';

const SLOP = 8;

/**
 * Lets a finger slide across a row of bars and pick each one as it passes, like the charts in a health
 * app. A plain tap still clicks the bar itself. Spread the result on the element whose children are the
 * bars; it needs `touch-action: pan-y` so the page still scrolls vertically.
 */
export function useScrub(pick: (index: number) => void) {
  const start = useRef<number | null>(null);
  const at = useRef<number | null>(null);
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      start.current = e.clientX;
      at.current = null;
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (start.current === null || (at.current === null && Math.abs(e.clientX - start.current) < SLOP)) return;
      if (e.pointerType === 'mouse' && !e.buttons) return void (start.current = null);
      let best = 0;
      let distance = Infinity;
      [...e.currentTarget.children].forEach((c, i) => {
        const r = c.getBoundingClientRect();
        const d = Math.abs(e.clientX - (r.left + r.width / 2));
        if (d < distance) [best, distance] = [i, d];
      });
      if (best === at.current) return;
      at.current = best;
      pick(best);
    },
    onPointerUp: () => void (start.current = null),
    onPointerCancel: () => void (start.current = null),
    // The click that ends a slide must not toggle the bar under the finger.
    onClickCapture: (e: MouseEvent<HTMLElement>) => {
      if (at.current !== null) e.stopPropagation();
      at.current = null;
    },
  };
}
