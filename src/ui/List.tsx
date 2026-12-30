import { createContext, useContext, useRef, type ReactNode } from 'react';
import { IconChevronRight } from '../components/icons';
import { useContextMenu, type MenuAction } from './ContextMenu';
import { hasFinePointer } from './desktop';
import { haptic, type HapticKind } from './haptics';
import { useMotionParts } from './motionLoader';

const LiveContext = createContext(false);

/**
 * A titled card of rows. `aside` sits at the end of the title line (a total, "See all").
 *
 * `live` is for lists whose rows come and go (history, reminders): removed rows collapse and fade
 * with spring.smooth, siblings slide into the gap, inserted rows ease in. Rows need stable `key`s,
 * and children must be rows (no fragments). The animation code loads after first paint; until then
 * rows simply appear and disappear.
 */
export function ListGroup({
  title,
  aside,
  footer,
  live = false,
  children,
  label,
}: {
  title?: string;
  aside?: ReactNode;
  footer?: ReactNode;
  live?: boolean;
  children: ReactNode;
  /** Accessible name when there is no visible title. */
  label?: string;
}) {
  const parts = useMotionParts();
  const animated = live && parts !== null;
  return (
    <section className="ui-group">
      {title && <GroupHeader title={title} aside={aside} />}
      <LiveContext.Provider value={animated}>
        <ul className="ui-list" aria-label={title ?? label}>
          {animated && parts ? <parts.LiveBoundary>{children}</parts.LiveBoundary> : children}
        </ul>
      </LiveContext.Provider>
      {footer && <p className="ui-note">{footer}</p>}
    </section>
  );
}

export function GroupHeader({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="ui-group-header">
      <h2>{title}</h2>
      {aside}
    </div>
  );
}

export interface SwipeAction {
  label: string;
  icon?: ReactNode;
  /** positive = green, destructive = red. */
  tone: 'positive' | 'destructive';
  /** Runs when the swipe commits. The row springs back afterwards unless it has been removed. */
  onCommit: () => void | Promise<void>;
}

export interface RowProps {
  /** Shown in a round tinted 44 px circle. */
  icon?: ReactNode;
  /** Replaces the circle: a reminder ring or a mileage gauge. */
  media?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Status colour for the subtitle. */
  tone?: 'overdue' | 'soon';
  /** Strong trailing value, with a quiet line under it. */
  value?: ReactNode;
  note?: ReactNode;
  /** Replaces `value`. */
  trailing?: ReactNode;
  /** A button beside the row's own (e.g. Done). */
  action?: ReactNode;
  /** Makes the row a button with press highlight. */
  onPress?: () => void;
  /** Show a chevron. Only when the row navigates. */
  chevron?: boolean;
  disabled?: boolean;
  selected?: boolean;
  haptic?: HapticKind | false;
  /** Long-press / right-click menu: the item's 3-5 most useful actions, destructive last. */
  menu?: MenuAction[];
  /**
   * Swipe actions (touch and mouse): trailing (swipe left) for destructive, leading (swipe right)
   * for positive. Slow drag past 50% or a flick commits, with a haptic at the threshold. Every
   * swipe action must also exist in `menu` or the row's detail, as a visible alternative.
   */
  swipe?: { leading?: SwipeAction; trailing?: SwipeAction };
}

/**
 * States: default, pressed (highlight on touch-down, fades out over fade.fast), focus-visible ring,
 * hover (pointer devices only), selected (tinted), disabled.
 */
export function Row({ icon, media, title, subtitle, tone, value, note, trailing, action, onPress, chevron, disabled, selected, haptic: hapticKind = false, menu: menuActions, swipe }: RowProps) {
  const live = useContext(LiveContext);
  const parts = useMotionParts();
  const ctx = useContextMenu(disabled ? undefined : menuActions);
  const dragged = useRef(false);
  // Swipe is a touch gesture; with a mouse the same actions are in the right-click menu and the detail panel.
  const canSwipe = !disabled && !!(swipe?.leading || swipe?.trailing) && !hasFinePointer();

  const lead = media ?? (icon && <span className="ui-row-icon">{icon}</span>);
  const body = (
    <>
      {lead}
      <span className="ui-row-text">
        <span className="ui-row-title">{title}</span>
        {subtitle && (
          <span className="ui-row-subtitle" data-tone={tone}>
            {subtitle}
          </span>
        )}
      </span>
      {(trailing != null || value != null || chevron) && (
        <span className="ui-row-tail">
          {trailing ??
            (value != null && (
              <span className="ui-row-end">
                <span className="ui-row-value">{value}</span>
                {note && <span className="ui-row-subtitle">{note}</span>}
              </span>
            ))}
          {chevron && <IconChevronRight size={18} />}
        </span>
      )}
    </>
  );

  const content = onPress ? (
    <button
      {...ctx.handlers}
      type="button"
      className="ui-row"
      data-selected={selected || undefined}
      disabled={disabled}
      onClick={() => {
        // A long-press or a swipe must not also activate the row.
        if (ctx.consumeClick() || dragged.current) return;
        if (hapticKind) haptic(hapticKind);
        onPress();
      }}
    >
      {body}
    </button>
  ) : (
    <div {...ctx.handlers} className="ui-row" data-selected={selected || undefined} aria-disabled={disabled || undefined}>
      {body}
    </div>
  );

  const line = action ? (
    <div className="ui-row-line" data-selected={selected || undefined}>
      {content}
      {action}
    </div>
  ) : (
    content
  );

  // Swipe needs the motion code; until it has loaded the row is simply not swipeable (the same
  // actions are in the long-press menu and the row's detail).
  const swiped =
    canSwipe && swipe && parts ? (
      <parts.SwipeLayer swipe={swipe} dragged={dragged}>
        {line}
      </parts.SwipeLayer>
    ) : (
      line
    );

  return live && parts ? (
    <parts.LiveItem>{swiped}</parts.LiveItem>
  ) : (
    <li className="ui-row-item">{swiped}</li>
  );
}
