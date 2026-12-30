import { useRef, type KeyboardEvent } from 'react';
import { haptic } from './haptics';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

/**
 * The selection pill slides between segments with spring.snappy (a single transform-only CSS transition,
 * retargeting from its current position on rapid taps) and fires a selection haptic. Arrow keys move selection.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  tone = 'page',
}: {
  options: readonly SegmentOption<T>[];
  /** null, or a value that isn't an option: nothing is selected. */
  value: T | null;
  onChange: (v: T) => void;
  label: string;
  /** `hero` sits on the navy header. */
  tone?: 'page' | 'hero';
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const select = (v: T, focusIndex?: number) => {
    if (v !== value) {
      haptic('selection');
      onChange(v);
    }
    if (focusIndex !== undefined) refs.current[focusIndex]?.focus();
  };

  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + options.length) % options.length;
    select(options[next].value, next);
  };

  const index = options.findIndex((o) => o.value === value);

  return (
    <div className="ui-seg" data-tone={tone} data-none={index < 0 || undefined} role="radiogroup" aria-label={label} style={{ ['--n' as string]: options.length, ['--i' as string]: Math.max(0, index) }}>
      {/* One pill, moved by a CSS transform transition only: it can only animate when the index changes, never on mount. */}
      <span className="ui-seg-pill" aria-hidden="true" />
      {options.map((o, i) => (
        <Segment
          key={o.value}
          active={o.value === value}
          focusable={i === Math.max(0, index)}
          label={o.label}
          buttonRef={(el) => (refs.current[i] = el)}
          onSelect={() => select(o.value)}
          onKeyDown={(e) => onKey(e, i)}
        />
      ))}
    </div>
  );
}

function Segment({
  active,
  focusable,
  label,
  buttonRef,
  onSelect,
  onKeyDown,
}: {
  active: boolean;
  /** One stop for the Tab key; the arrows do the rest. */
  focusable: boolean;
  label: string;
  buttonRef: (el: HTMLButtonElement | null) => void;
  onSelect: () => void;
  onKeyDown: (e: KeyboardEvent) => void;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      role="radio"
      aria-checked={active}
      tabIndex={focusable ? 0 : -1}
      className="ui-seg-item"
      data-active={active || undefined}
      onClick={onSelect}
      onKeyDown={onKeyDown}
    >
      <span className="ui-seg-label">{label}</span>
    </button>
  );
}
