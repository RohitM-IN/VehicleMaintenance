/**
 * Touch-down feedback (DESIGN.md S6.1), for everything that can be tapped. One set of listeners on the
 * document puts `data-pressed` on the control under the finger in the same frame; CSS does the rest.
 * No component has to opt in, so nothing tappable can be left without a response, and a press never
 * causes a re-render.
 *
 * It lets go when the finger lifts, slides off the control or starts to scroll. A quick tap lasts about
 * 60 ms, too short to see, so a press is held for at least MIN_MS before it springs back.
 */
const TARGETS = 'button, summary, .ui-chip, .ui-toggle, .ui-table tbody tr';
const MIN_MS = 100;
/** Sideways travel (px) after which a row is being swiped, not pressed. */
const SWIPE_SLOP = 10;

export function installPress(): void {
  let el: HTMLElement | null = null;
  let since = 0;
  let startX = 0;

  const release = (now: boolean) => {
    const target = el;
    if (!target) return;
    el = null;
    const left = now ? 0 : MIN_MS - (performance.now() - since);
    if (left <= 0) target.removeAttribute('data-pressed');
    else window.setTimeout(() => target !== el && target.removeAttribute('data-pressed'), left);
  };

  const options = { capture: true, passive: true } as const;
  document.addEventListener(
    'pointerdown',
    (e) => {
      release(true);
      if (!e.isPrimary || e.button !== 0) return;
      const target = (e.target as Element | null)?.closest<HTMLElement>(TARGETS);
      if (!target || target.matches(':disabled, [data-disabled]')) return;
      el = target;
      since = performance.now();
      startX = e.clientX;
      target.setAttribute('data-pressed', 'true');
    },
    options
  );
  // Touch pointers stay with the element they started on, so leaving it has to be measured.
  document.addEventListener(
    'pointermove',
    (e) => {
      if (!el) return;
      if (e.pointerType !== 'mouse' && el.classList.contains('ui-row') && Math.abs(e.clientX - startX) > SWIPE_SLOP) return release(true);
      const r = el.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) release(true);
    },
    options
  );
  document.addEventListener('pointerup', () => release(false), options);
  document.addEventListener('pointercancel', () => release(true), options);
}
