/**
 * Scroll positions across route changes. Going somewhere new starts at the top; coming back returns to
 * where you were. Both screens are on the page while they animate, so the one leaving is shifted by the
 * difference to stay where it visually was.
 */
const saved = new Map<string, number>();
let leave = 0;
let target = 0;

export function beginRouteChange(from: string, to: string, back: boolean): void {
  leave = typeof window === 'undefined' ? 0 : window.scrollY;
  saved.set(from, leave);
  target = back ? savedScroll(to) : 0;
}
export const savedScroll = (key: string): number => saved.get(key) ?? 0;
/** Where the page scrolls to for the screen coming in. */
export const getEnterScroll = (): number => target;
/** How far the leaving screen has to move up to stay put. */
export const getLeaveOffset = (): number => leave - target;
