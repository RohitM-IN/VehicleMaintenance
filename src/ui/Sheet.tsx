import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from 'react';
import { IconClose } from '../components/icons';
import { IconButton } from './Button';
import { loadMotion, useMotionParts } from './motionLoader';
import type { SheetProps } from './SheetImpl';
import { swapIn } from './swapIn';

export type { SheetProps };

export interface SheetApi {
  titleId: string;
  /** Closes, or asks first when there is unsaved input. */
  requestClose: () => void;
  /** Unsaved input: dismissal asks "Discard changes?" instead of closing silently (S7). */
  setDirty: (form: string, dirty: boolean) => void;
  /** True once the sheet has arrived: content that appears after that eases in by itself. */
  isOpen: () => boolean;
}

export const SheetContext = createContext<SheetApi>({ titleId: '', requestClose: () => {}, setDirty: () => {}, isOpen: () => false });
export const useSheet = () => useContext(SheetContext);

/**
 * Bottom sheet on phones, centred dialog from tablet width (see SheetImpl). The implementation and its
 * animation code live in the lazily loaded motion chunk; opening a sheet requests it immediately, and
 * it is normally already there (prefetched after first paint).
 */
export function Sheet(props: SheetProps) {
  const parts = useMotionParts();
  // Mount on first open only: a closed sheet that has never been shown costs nothing, which keeps
  // screens quick to appear. After that it stays mounted for its exit.
  const everOpened = useRef(false);
  if (props.open) {
    everOpened.current = true;
    void loadMotion();
  }
  if (!everOpened.current || !parts) return null;
  return <parts.SheetImpl {...props} />;
}

/** Top of a sheet: a title (or any control) and Close. Dragging it down dismisses the sheet. */
export function SheetHead({ title, children }: { title?: string; children?: ReactNode }) {
  const { titleId, requestClose, isOpen } = useSheet();
  const lead = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (isOpen()) swapIn(lead.current);
  }, [isOpen]);
  return (
    <header className="ui-sheet-header" data-drag-handle>
      <div className="ui-sheet-lead" ref={lead}>
        {title && (
          <h2 className="ui-sheet-title" id={titleId}>
            {title}
          </h2>
        )}
        {children}
      </div>
      <IconButton label="Close" icon={<IconClose size={20} />} onClick={requestClose} />
    </header>
  );
}

/** The scrolling part. Its last few pixels fade so it is clear when there is more below. */
export function SheetBody({ children, hidden = false, from }: { children: ReactNode; /** Its form is out of view. */ hidden?: boolean; /** Side it comes in from when it takes over from a neighbour. */ from?: 'left' | 'right' }) {
  const { isOpen } = useSheet();
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!hidden && isOpen()) swapIn(body.current, from);
  }, [hidden, isOpen, from]);
  return (
    <div className="ui-sheet-body" ref={body}>
      {children}
    </div>
  );
}

/** Pinned under the scrolling part: the form's one main button. */
export function SheetFoot({ children }: { children: ReactNode }) {
  return <div className="ui-sheet-foot">{children}</div>;
}
