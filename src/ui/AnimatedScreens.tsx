import { forwardRef, useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, animate, m, useDragControls, useIsPresent, useMotionValue, useReducedMotion, useTransform, type MotionValue, type Variants } from 'motion/react';
import { breakpoints, fade, fadeMotion, motionValues, spring, springs } from '../design/tokens';
import { resolveDrag } from './gestures';
import { haptic } from './haptics';
import { getLeaveOffset } from './leaveScroll';
import { MotionScope } from './MotionScope';

/** How the route changed: switching tabs, going deeper, coming back, or `none` when the browser already animated it. */
export type TransitionKind = 'tab' | 'push' | 'back' | 'none';

/* ---------------------------------------------------------------- phones: slide + parallax */

/** How far the screen underneath sits to the left, as a share of the width. */
const PARALLAX = 0.28;
const width = () => window.innerWidth;

/** The swiped screen's own position while a back swipe finishes, so the screen underneath carries on from it. */
let swipe: MotionValue<number> | null = null;
/** 1 = fully covered, 0 = fully uncovered. */
const covered = (x = swipe?.get() ?? 0) => 1 - Math.min(1, Math.max(0, x / width()));

/**
 * DESIGN.md S5.4. Push: the new screen slides in from the right over the old one, which moves a little to
 * the left and dims. Back is the same thing in reverse. Only transforms move, and both screens stay
 * opaque, so there is nothing to flash through. Tab switches swap at once; the content of the new screen
 * eases in with CSS (`.ui-tab-in`).
 * `y` keeps the leaving screen where it was while the page scroll changes under it.
 */
const slide: Variants = {
  enter: (k: TransitionKind) => (k === 'push' ? { x: width() } : k === 'back' ? { x: -width() * PARALLAX * covered() } : { x: 0 }),
  center: { x: 0, transition: { x: spring.page } },
  exit: (k: TransitionKind) =>
    k === 'push'
      ? { x: -width() * PARALLAX, y: -getLeaveOffset(), transition: { x: spring.page, y: { duration: 0 } } }
      : k === 'back'
        ? { x: width(), y: -getLeaveOffset(), transition: { x: spring.page, y: { duration: 0 } } }
        : { opacity: 1, transition: { duration: 0 } },
};
const dim: Variants = {
  enter: (k: TransitionKind) => ({ opacity: k === 'back' ? covered() : 0 }),
  center: { opacity: 0, transition: spring.page },
  exit: (k: TransitionKind) => ({ opacity: k === 'push' ? 1 : 0, transition: k === 'push' ? spring.page : { duration: 0 } }),
};

/* ---------------------------------------------------------------- tablets and up: a short move with a fade */

/** Sliding a whole large screen is too much movement. The leaving screen stays opaque while the other fades in over it. */
const shift: Variants = {
  enter: (k: TransitionKind) => (k === 'push' ? { x: motionValues.enterOffsetLg, opacity: 0 } : k === 'back' ? { x: -motionValues.enterOffsetMd, opacity: 0 } : { opacity: 1 }),
  center: { x: 0, opacity: 1, transition: { x: spring.smooth, opacity: fadeMotion.standard } },
  exit: (k: TransitionKind) =>
    k === 'push'
      ? { x: -motionValues.enterOffsetMd, y: -getLeaveOffset(), opacity: 0.999, transition: { x: spring.smooth, y: { duration: 0 }, opacity: { duration: fade.standard.ms / 1000 } } }
      : k === 'back'
        ? { x: motionValues.enterOffsetLg, y: -getLeaveOffset(), opacity: 0, transition: { x: spring.smooth, y: { duration: 0 }, opacity: fadeMotion.standard } }
        : { opacity: 1, transition: { duration: 0 } },
};

/** Reduce Motion (S5.6): no slide, no parallax: every change is a plain crossfade. */
const reducedFade = { duration: motionValues.reducedFadeMs / 1000 };
const reducedVariants: Variants = {
  enter: (k: TransitionKind) => ({ opacity: k === 'back' ? 1 : 0 }),
  center: { opacity: 1, transition: { opacity: { ...fadeMotion.standard, ...reducedFade } } },
  exit: (k: TransitionKind) => ({ opacity: k === 'back' ? 0 : 0.999, y: -getLeaveOffset(), transition: { y: { duration: 0 }, opacity: reducedFade } }),
};

/**
 * Animates between routes. Every route is a `Layer` with its own position, so an interrupted or
 * overlapping transition (rapid taps, a swipe that is still settling) never shares state.
 */
export function AnimatedScreens({
  routeKey,
  kind,
  pushed,
  under,
  onBack,
  children,
}: {
  routeKey: string;
  kind: TransitionKind;
  pushed: boolean;
  /** The screen below a pushed one and where it was scrolled to, for the back swipe to uncover. */
  under?: () => { screen: ReactNode; scroll: number };
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <MotionScope>
      <AnimatePresence mode="popLayout" initial={false} custom={kind}>
        <Layer key={routeKey} kind={kind} pushed={pushed} under={under} onBack={onBack}>
          {children}
        </Layer>
      </AnimatePresence>
    </MotionScope>
  );
}

/** One screen. Pushed ones can be swiped back from the left edge: the screen follows 1:1, release velocity decides (S5.3). */
// Must forward its ref: AnimatePresence (popLayout) uses it to measure the leaving screen and take it
// out of the flow, so the entering screen starts at the top instead of below the old one.
const Layer = forwardRef<HTMLDivElement, { kind: TransitionKind; pushed: boolean; under?: () => { screen: ReactNode; scroll: number }; onBack: () => void; children: ReactNode }>(function Layer(
  { kind, pushed, under, onBack, children },
  ref
) {
  const x = useMotionValue(0);
  const controls = useDragControls();
  const present = useIsPresent();
  const reduced = useReducedMotion();
  // Decided once: turning the phone must not change the rules halfway.
  const [phone] = useState(() => width() < breakpoints.wide);
  const instant = kind === 'none' || (kind === 'tab' && !reduced);
  // While the layer animates: promote it to its own GPU layer up front and swap blurred bars for solid
  // ones (backdrop-filter inside an animating opacity/transform group flickers on phones, then pops).
  const [busy, setBusy] = useState(!instant);
  // The screen underneath only exists while an edge swipe might uncover it.
  const [peek, setPeek] = useState<{ screen: ReactNode; scroll: number } | null>(null);
  useEffect(() => {
    swipe = null; // consumed by `enter`
    const t = window.setTimeout(() => setBusy(false), 700); // safety net if no animation event fires
    return () => window.clearTimeout(t);
  }, []);

  const startSwipe = (e: React.PointerEvent) => {
    controls.start(e);
    if (!phone || reduced || !under) return;
    setPeek(under());
    const done = () => {
      window.removeEventListener('pointerup', done);
      window.removeEventListener('pointercancel', done);
      // A touch that never became a swipe.
      window.setTimeout(() => x.get() < 1 && !x.isAnimating() && setPeek(null), 50);
    };
    window.addEventListener('pointerup', done);
    window.addEventListener('pointercancel', done);
  };

  return (
    <>
      {present && peek && <Under x={x} {...peek} />}
      <m.div
        ref={ref}
        className={kind === 'tab' && !reduced ? 'ui-screen-layer ui-tab-in' : 'ui-screen-layer'}
        data-busy={busy || !!peek || undefined}
        data-pushed={pushed || undefined}
        data-leaving={!present || undefined}
        onAnimationStart={() => !(instant && present) && setBusy(true)}
        onAnimationComplete={() => setBusy(false)}
        custom={kind}
        variants={reduced ? reducedVariants : phone ? slide : shift}
        initial="enter"
        animate="center"
        exit="exit"
        style={{ x }}
        drag={pushed ? 'x' : false}
        dragListener={false}
        dragControls={controls}
        dragConstraints={{ left: 0, right: window.innerWidth }}
        dragElastic={{ left: 0, right: 0.02 }}
        dragMomentum={false}
        onDragEnd={(_, info) => {
          const settle = { type: 'spring' as const, ...springs.page, mass: 1, velocity: info.velocity.x };
          if (resolveDrag(x.get(), info.velocity.x, width()) === 'commit') {
            haptic('impactLight');
            // Keep moving while the route catches up; the exit takes over from wherever it is by then.
            swipe = x;
            animate(x, width(), settle);
            onBack();
          } else {
            animate(x, 0, settle).then(() => setPeek(null));
          }
        }}
      >
        {children}
        {phone && !reduced && !pushed && <m.div className="ui-dim" variants={dim} custom={kind} aria-hidden="true" />}
        {pushed && <div className="ui-edge-swipe" onPointerDown={startSwipe} aria-hidden="true" />}
      </m.div>
    </>
  );
});

/** The previous screen, moving with the finger exactly as it will once it takes over. */
function Under({ x, screen, scroll }: { x: MotionValue<number>; screen: ReactNode; scroll: number }) {
  const shiftX = useTransform(x, (v) => -width() * PARALLAX * covered(v));
  const shade = useTransform(x, (v) => covered(v));
  const [top] = useState(() => window.scrollY - scroll);
  return (
    <m.div className="ui-screen-layer ui-under" data-busy style={{ x: shiftX, top }} aria-hidden="true" {...{ inert: '' }}>
      {screen}
      <m.div className="ui-dim" style={{ opacity: shade }} />
    </m.div>
  );
}
