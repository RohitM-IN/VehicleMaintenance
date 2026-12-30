import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Banner, Button, SheetBody, SheetFoot, haptic, useSheet } from '../ui';

/**
 * Shared behaviour for the entry forms: busy flag, dirty flag (drives "Discard changes?"),
 * per-field errors (shown on submit, then cleared as the user fixes the field) and a plain
 * failure message that never leads with a raw error.
 */
export function useEntryForm() {
  const key = useId();
  const { setDirty: tellSheet } = useSheet();
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    tellSheet(key, dirty && !busy);
    return () => tellSheet(key, false);
  }, [tellSheet, key, dirty, busy]);

  /** Takes a message for every field that is wrong; true when there are none. */
  const check = (problems: Record<string, string | false>) => {
    const next = Object.fromEntries(Object.entries(problems).filter((e): e is [string, string] => !!e[1]));
    setErrors(next);
    const ok = Object.keys(next).length === 0;
    if (!ok) haptic('error');
    return ok;
  };

  /** Runs `work`; on success fires the success haptic, on failure keeps the sheet open with a message. */
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setFailure(null);
    try {
      await work();
      haptic('success');
    } catch (e) {
      setFailure((e as Error).message || 'Unknown error');
      setBusy(false);
    }
  };

  const submit = (handler: (f: FormData) => Promise<void> | void) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void handler(new FormData(e.currentTarget));
  };

  return {
    busy,
    errors,
    failure,
    markDirty: () => setDirty(true),
    clearError: (name: string) => setErrors((prev) => (prev[name] ? { ...prev, [name]: '' } : prev)),
    check,
    run,
    submit,
  };
}

/** A form inside a sheet: scrolling fields, a plain failure message, and the save button pinned below. */
export function SheetForm({
  form,
  save,
  onSave,
  onEdit,
  hidden,
  from,
  what,
  children,
}: {
  form: ReturnType<typeof useEntryForm>;
  /** Save button label. */
  save: string;
  onSave: (f: FormData) => Promise<void> | void;
  /** Called with the current values on every change. */
  onEdit?: (f: FormData) => void;
  hidden?: boolean;
  /** Side the fields come in from when switching between two forms. */
  from?: 'left' | 'right';
  /** "save the fill-up": finishes the sentence "Couldn't …". */
  what: string;
  children: ReactNode;
}) {
  return (
    <form
      noValidate
      hidden={hidden}
      onSubmit={form.submit(onSave)}
      onChange={(e) => {
        form.markDirty();
        onEdit?.(new FormData(e.currentTarget));
      }}
    >
      <SheetBody hidden={hidden} from={from}>
        {children}
        {form.failure && (
          <Banner tone="error">
            Couldn't {what}. {form.failure}
          </Banner>
        )}
      </SheetBody>
      <SheetFoot>
        <Button type="submit" size="large" fullWidth loading={form.busy}>
          {save}
        </Button>
      </SheetFoot>
    </form>
  );
}
