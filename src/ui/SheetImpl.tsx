import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, animate, m, useDragControls, useIsPresent, useMotionValue, usePresence, useTransform } from 'motion/react';
import { breakpoints, fadeMotion, prefersReducedMotion, spring, springs } from '../design/tokens';
import { useBackToClose } from './backToClose';
import { Button } from './Button';
import { haptic } from './haptics';
import { MotionScope } from './MotionScope';
import { SheetContext, type SheetApi } from './Sheet';
import { useMediaQuery } from './useMediaQuery';

export interface SheetProps {
  open: boolean;
  /** Called after any dismissal (Close, scrim tap, Escape, drag down) once unsaved input is resolved. */
  onClose: () => void;
  /** Accessible name when the content has no `SheetHead` title. */
  label?: string;
  /** `SheetHead`, `SheetBody`, `SheetFoot`, or a form around the last two. */
  children: ReactNode;
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Bottom sheet on phones: as tall as its content, up to nearly full height, with drag-to-dismiss
 * (release velocity is handed to spring.smooth, the scrim follows the drag). Centred dialog from tablet
 * width. Focus is trapped while open and restored on close.
 */
export function SheetImpl(props: SheetProps) {
  const wide = useMediaQuery(`(min-width: ${breakpoints.wide}px)`);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <MotionScope>
      <AnimatePresence>{props.open && (wide ? <Dialog key="dialog" {...props} /> : <BottomSheet key="sheet" {...props} />)}</AnimatePresence>
    </MotionScope>,
    document.body
  );
}

/** Roughly how long a sheet takes to arrive. */
const OPEN_MS = 350;

/** Sheets can overlap for a moment (one leaving while the next arrives), so the page lock is counted. */
let locks = 0;
let unlocked = '';

function useSheetBehavior(panel: React.RefObject<HTMLElement>, onClose: () => void, open: boolean) {
  const titleId = useId();
  const dirty = useRef(new Set<string>());
  const [confirming, setConfirming] = useState(false);
  const openedAt = useRef(performance.now());

  const attemptClose = () => {
    if (dirty.current.size) {
      haptic('warning');
      setConfirming(true);
    } else onClose();
  };
  const attemptRef = useRef(attemptClose);
  attemptRef.current = attemptClose;
  // Back asks first when there is unsaved input; pressed again on that question it means "keep editing".
  useBackToClose(open, () => {
    if (confirming) setConfirming(false);
    else attemptClose();
    return confirming || dirty.current.size > 0;
  });

  // Scroll lock for the page behind.
  useEffect(() => {
    if (locks++ === 0) {
      unlocked = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    return () => {
      if (--locks === 0) document.body.style.overflow = unlocked;
    };
  }, []);

  // Focus trap + Escape + restore.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        attemptRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.({ preventScroll: true });
    };
  }, [panel]);

  // When the content changes in place (details to form), focus must not fall back to the page behind.
  useEffect(() => {
    if (panel.current && !panel.current.contains(document.activeElement)) panel.current.focus({ preventScroll: true });
  });

  const api = useMemo<SheetApi>(() => ({ titleId, requestClose: () => attemptRef.current(), setDirty: (form, on) => void (on ? dirty.current.add(form) : dirty.current.delete(form)), isOpen: () => performance.now() - openedAt.current > OPEN_MS }), [titleId]);
  return { api, dirty, attemptClose, confirming, keepEditing: () => setConfirming(false) };
}

function Discard({ onKeep, onDiscard }: { onKeep: () => void; onDiscard: () => void }) {
  return (
    <div className="ui-sheet-discard" role="alertdialog" aria-label="Discard changes?">
      <p className="ui-sheet-title">Discard changes?</p>
      <p className="ui-note">What you've typed won't be saved.</p>
      <div className="ui-actions">
        <Button variant="secondary" onClick={onKeep}>
          Keep editing
        </Button>
        <Button variant="destructive" onClick={onDiscard}>
          Discard
        </Button>
      </div>
    </div>
  );
}

function BottomSheet({ onClose, label, children }: SheetProps) {
  const panel = useRef<HTMLDivElement>(null);
  const controls = useDragControls();
  const [isPresent, safeToRemove] = usePresence();
  const beh = useSheetBehavior(panel, onClose, isPresent);

  const H = window.innerHeight;
  const height = () => panel.current?.offsetHeight || H;
  const y = useMotionValue(H);
  const scrimOpacity = useTransform(y, (v) => Math.max(0, Math.min(1, 1 - v / height())));

  /** Speed the sheet was thrown away with, so closing continues the gesture. */
  const thrown = useRef(0);
  const dragging = useRef(false);

  // Enter, then exit when AnimatePresence says we're leaving. Both are springs from the live value,
  // so a drag in flight is never interrupted by a jump.
  useLayoutEffect(() => {
    y.set(height());
    const a = animate(y, 0, { type: 'spring', ...springs.smooth, mass: 1 });
    return () => a.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (isPresent) return;
    animate(y, height() + 60, { type: 'spring', ...springs.page, mass: 1, velocity: Math.max(0, thrown.current) }).then(safeToRemove);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPresent]);

  // The sheet is as tall as its content. When that changes (more fields, details turning into a form) the
  // top edge travels to its new height instead of jumping.
  useEffect(() => {
    const el = panel.current!;
    if (!isPresent || prefersReducedMotion()) return;
    let last = el.offsetHeight;
    let viewport = window.innerHeight;
    const observer = new ResizeObserver(() => {
      const grown = el.offsetHeight - last;
      last += grown;
      const keyboard = window.innerHeight !== viewport;
      viewport = window.innerHeight;
      if (keyboard || dragging.current || Math.abs(grown) < 2) return;
      const velocity = y.getVelocity();
      y.jump(y.get() + grown);
      // Motion writes on the next frame; this one is about to be painted.
      el.style.transform = `translateY(${y.get()}px)`;
      animate(y, 0, { type: 'spring', ...springs.smooth, mass: 1, velocity });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [isPresent, y]);

  const settle = (velocity: number) => {
    dragging.current = false;
    const leaving = y.get() + velocity * 0.25 > height() / 2;
    if (leaving && !beh.dirty.current.size) {
      thrown.current = velocity;
      return onClose();
    }
    animate(y, 0, { type: 'spring', ...springs.smooth, mass: 1, velocity: leaving ? 0 : velocity });
    // Spring back and ask, rather than discarding silently.
    if (leaving) beh.attemptClose();
  };
  const settleRef = useRef(settle);
  settleRef.current = settle;

  // Content that is scrolled to its top hands a downward pull over to the sheet (S6.2).
  useEffect(() => {
    const el = panel.current!;
    let start: { x: number; y: number; body: Element } | null = null;
    let trail: { t: number; y: number }[] = [];
    const onStart = (e: TouchEvent) => {
      const body = (e.target as Element).closest('.ui-sheet-body');
      start = body && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, body } : null;
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      if (!dragging.current) {
        if (!dx && !dy) return;
        // Decided by the first movement: anything but a pull down from the top is a normal scroll.
        if (start.body.scrollTop > 0 || dy <= Math.abs(dx) || !e.cancelable) return void (start = null);
        dragging.current = true;
        trail = [];
      }
      if (e.cancelable) e.preventDefault();
      trail = [...trail.filter((p) => e.timeStamp - p.t < 80), { t: e.timeStamp, y: dy }];
      y.set(Math.max(0, dy));
    };
    const onEnd = (e: TouchEvent) => {
      if (start && dragging.current) {
        const first = trail.find((p) => e.timeStamp - p.t < 80);
        const last = trail[trail.length - 1];
        settleRef.current(first && last.t > first.t ? ((last.y - first.y) / (last.t - first.t)) * 1000 : 0);
      }
      start = null;
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  }, [y]);

  return (
    <>
      <m.div className="ui-scrim" style={{ opacity: scrimOpacity }} onClick={beh.attemptClose} aria-hidden="true" />
      <m.div
        ref={panel}
        className="ui-sheet ui-sheet-bottom"
        role="dialog"
        data-leaving={!isPresent || undefined}
        aria-modal="true"
        aria-labelledby={label ? undefined : beh.api.titleId}
        aria-label={label}
        tabIndex={-1}
        style={{ y }}
        drag="y"
        dragListener={false}
        dragControls={controls}
        dragConstraints={{ top: 0, bottom: H }}
        dragElastic={{ top: 0.08, bottom: 0 }}
        dragMomentum={false}
        onDragStart={() => void (dragging.current = true)}
        onDragEnd={(_, info) => settle(info.velocity.y)}
        onPointerDownCapture={(e) => {
          // Drag from the header only; the body keeps its own scroll.
          const t = e.target as HTMLElement;
          if (t.closest('[data-drag-handle]') && !t.closest('button, input, select, textarea, a')) controls.start(e);
        }}
      >
        <SheetContext.Provider value={beh.api}>{children}</SheetContext.Provider>
        {beh.confirming && <Discard onKeep={beh.keepEditing} onDiscard={onClose} />}
      </m.div>
    </>
  );
}

function Dialog({ onClose, label, children }: SheetProps) {
  const panel = useRef<HTMLDivElement>(null);
  const isPresent = useIsPresent();
  const beh = useSheetBehavior(panel, onClose, isPresent);

  return (
    <>
      <m.div
        className="ui-scrim"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: fadeMotion.exit }}
        transition={fadeMotion.standard}
        onClick={beh.attemptClose}
        aria-hidden="true"
      />
      <div className="ui-dialog-wrap">
        <m.div
          ref={panel}
          className="ui-sheet ui-sheet-dialog"
          role="dialog"
          data-leaving={!isPresent || undefined}
          aria-modal="true"
          aria-labelledby={label ? undefined : beh.api.titleId}
          aria-label={label}
          tabIndex={-1}
          initial={{ opacity: 0, scale: 0.96, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, transition: fadeMotion.exit }}
          transition={{ default: spring.smooth, opacity: fadeMotion.standard }}
        >
          <SheetContext.Provider value={beh.api}>{children}</SheetContext.Provider>
          {beh.confirming && <Discard onKeep={beh.keepEditing} onDiscard={onClose} />}
        </m.div>
      </div>
    </>
  );
}
