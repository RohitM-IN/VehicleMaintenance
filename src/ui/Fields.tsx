import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { shake } from '../design/tokens';
import { haptic } from './haptics';

/** Plays the validation shake (3 cycles, 6 pt, 300 ms) with an error haptic. Skipped under Reduce Motion. */
function useErrorFeedback(error: string | null | undefined) {
  const ref = useRef<HTMLElement | null>(null);
  const had = useRef(false);
  useEffect(() => {
    if (error && !had.current) {
      haptic('error');
      const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reduce && ref.current?.animate) {
        const d = shake.distance;
        const frames = Array.from({ length: shake.cycles * 2 + 1 }, (_, i) => ({
          transform: `translateX(${i === 0 || i === shake.cycles * 2 ? 0 : i % 2 ? -d : d}px)`,
        }));
        ref.current.animate(frames, { duration: shake.ms, easing: 'ease-in-out' });
      }
    }
    had.current = !!error;
  }, [error]);
  return ref;
}

interface FieldShellProps {
  label: string;
  hint?: string;
  error?: string | null;
  /** Shown after the control: km, L, ₹. */
  unit?: string;
  /** Label above a full-width control, for longer text. */
  stack?: boolean;
  children: (a: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
  /** Ref target for the shake. */
  shakeRef: React.MutableRefObject<HTMLElement | null>;
}

/** One line of a `FieldCard`: label (never a vanishing placeholder) with its hint or error under it, then the control. */
function FieldShell({ label, hint, error, unit, stack, children, shakeRef }: FieldShellProps) {
  const id = useId();
  const msgId = `${id}-msg`;
  const text = error || hint;
  return (
    <div className="ui-field" data-stack={stack || undefined} ref={(el) => void (shakeRef.current = el)}>
      <div className="ui-field-text">
        <label className="ui-field-label" htmlFor={id}>
          {label}
        </label>
        <p id={msgId} className="ui-field-msg" data-error={!!error || undefined} aria-live="polite">
          {text}
        </p>
      </div>
      {children({ id, describedBy: text ? msgId : undefined, invalid: !!error })}
      {unit && (
        <span className="ui-field-unit" aria-hidden="true">
          {unit}
        </span>
      )}
    </div>
  );
}

/** Groups fields on one card, with an optional title above and a note below. */
export function FieldCard({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  return (
    <section className="ui-fields">
      {title && <h3 className="ui-fields-title">{title}</h3>}
      <div className="ui-card">{children}</div>
      {footer && <p className="ui-note">{footer}</p>}
    </section>
  );
}

type Validate = (value: string) => string | null;

/** Validates on blur, not on every keystroke. A controlled `error` wins over the built-in check. */
function useBlurValidation(validate: Validate | undefined, required: boolean | undefined, label: string, controlled: string | null | undefined) {
  const [own, setOwn] = useState<string | null>(null);
  const check = (e: FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const v = e.currentTarget.value;
    setOwn(validate ? validate(v) : required && !v.trim() ? `Add ${label.toLowerCase()}` : null);
  };
  const clear = () => own && setOwn(null);
  return { error: controlled !== undefined ? controlled : own, check, clear };
}

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'id'> {
  label: string;
  hint?: string;
  error?: string | null;
  validate?: Validate;
  unit?: string;
  stack?: boolean;
  /** Large figures for the numbers that matter most. */
  big?: boolean;
}

export function TextField({ label, hint, error, validate, unit, stack, big, onBlur, onChange, required, ...input }: TextFieldProps) {
  const v = useBlurValidation(validate, required, label, error);
  const ref = useErrorFeedback(v.error);
  return (
    <FieldShell label={label} hint={hint} error={v.error} unit={unit} stack={stack} shakeRef={ref}>
      {({ id, describedBy, invalid }) => (
        <input
          {...input}
          id={id}
          className="ui-input"
          data-big={big || undefined}
          required={required}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onBlur={(e) => {
            v.check(e);
            onBlur?.(e);
          }}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            v.clear();
            onChange?.(e);
          }}
        />
      )}
    </FieldShell>
  );
}

export interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className' | 'id'> {
  label: string;
  hint?: string;
  error?: string | null;
}

export function TextArea({ label, hint, error, ...input }: TextAreaProps) {
  const ref = useErrorFeedback(error);
  return (
    <FieldShell label={label} hint={hint} error={error} stack shakeRef={ref}>
      {({ id, describedBy, invalid }) => (
        <textarea {...input} id={id} className="ui-input ui-textarea" aria-invalid={invalid || undefined} aria-describedby={describedBy} />
      )}
    </FieldShell>
  );
}

export interface ChoiceOption {
  value: string;
  label: string;
}

/** Pick one from a short list, all in view. Real radio buttons underneath, so it works with FormData and the keyboard. */
export function ChoiceField({
  label,
  name,
  options,
  defaultValue,
  value,
  onChange,
}: {
  label: string;
  name: string;
  options: readonly ChoiceOption[];
  defaultValue?: string;
  /** With `onChange`: the caller keeps the choice. */
  value?: string;
  onChange?: (value: string) => void;
}) {
  return (
    <fieldset className="ui-choices">
      <legend className="ui-field-label">{label}</legend>
      <div className="ui-chips">
        {options.map((o) => (
          <label key={o.value} className="ui-chip">
            <input
              type="radio"
              name={name}
              value={o.value}
              {...(value === undefined ? { defaultChecked: o.value === defaultValue } : { checked: o.value === value })}
              onChange={() => {
                haptic('selection');
                onChange?.(o.value);
              }}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export interface ToggleProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'type' | 'role' | 'children'> {
  label: string;
  /** Secondary line under the label. */
  description?: string;
}

/**
 * Switch row. A real checkbox underneath (`role="switch"`), so it works with FormData and the
 * keyboard. Touch-down stretches the thumb; the change snaps with spring.snappy + selection haptic.
 */
export function Toggle({ label, description, onChange, disabled, ...input }: ToggleProps) {
  return (
    <label className="ui-toggle" data-disabled={disabled || undefined}>
      <span className="ui-toggle-text">
        <span className="ui-toggle-label">{label}</span>
        {description && <span className="ui-toggle-desc">{description}</span>}
      </span>
      <input
        {...input}
        type="checkbox"
        role="switch"
        className="ui-toggle-input"
        disabled={disabled}
        onChange={(e) => {
          haptic('selection');
          onChange?.(e);
        }}
      />
      <span className="ui-toggle-track" aria-hidden="true">
        <span className="ui-toggle-thumb" />
      </span>
    </label>
  );
}
