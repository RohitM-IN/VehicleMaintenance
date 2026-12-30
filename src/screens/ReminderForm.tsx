import { useState } from 'react';
import { insertRow, updateRow } from '../lib/db';
import { fmtNum, fmtOdo, numOrNull, strOrNull, today } from '../lib/format';
import { distanceUnit, fieldValue, readDistance, showDistance } from '../lib/units';
import type { Reminder } from '../lib/types';
import { Button, FieldCard, SheetHead, TextArea, TextField, haptic, useToast } from '../ui';
import { SheetForm, useEntryForm } from './forms';
import { odometerOf, useEntryActions, type VehicleScope } from './shared';
import { useShell } from './shell';

const SUGGESTIONS = ['Engine oil & filter', 'Air filter', 'Insurance renewal', 'Tyre rotation', 'Brake fluid', 'Coolant', 'Battery check', 'Pollution check'];

/** Add or edit a reminder: what, how often, and when it was last done. */
export function ReminderForm({ scope, row }: { scope: VehicleScope; row?: Reminder }) {
  const { close, reload } = useShell();
  const act = useEntryActions();
  const toast = useToast();
  const form = useEntryForm();
  const [title, setTitle] = useState(row?.title ?? '');

  const save = async (f: FormData) => {
    const values = {
      vehicle_id: row?.vehicle_id ?? scope.vehicle.id,
      title: title.trim(),
      interval_km: readDistance(numOrNull(f.get('interval_km')), row?.interval_km) || null,
      interval_months: Math.round(numOrNull(f.get('interval_months')) ?? 0) || null,
      last_done_date: strOrNull(f.get('last_done_date')),
      last_done_odometer: readDistance(numOrNull(f.get('last_done_odometer')), row?.last_done_odometer),
      notes: strOrNull(f.get('notes')),
    };
    const positive = (v: number | null) => v !== null && v > 0;
    if (
      !form.check({
        title: !values.title && 'Name the item',
        interval_km: !positive(values.interval_km) && !positive(values.interval_months) && 'Add a distance or a time',
      })
    )
      return;
    await form.run(async () => {
      if (row) await updateRow('reminders', row.id, values);
      else await insertRow('reminders', values);
      await reload();
      close();
      toast({ message: row ? 'Changes saved' : 'Reminder added' });
    });
  };

  return (
    <>
      <SheetHead title={row ? 'Edit reminder' : 'Add reminder'} />
      <SheetForm form={form} save={row ? 'Save changes' : 'Save reminder'} what="save the reminder" onSave={save}>
        <FieldCard>
          <TextField
            stack
            big
            label="Item"
            name="title"
            autoCapitalize="sentences"
            enterKeyHint="next"
            placeholder="Engine oil & filter"
            value={title}
            error={form.errors.title}
            onChange={(e) => {
              setTitle(e.target.value);
              form.clearError('title');
            }}
          />
          {!row && (
            <div className="ui-choices" role="group" aria-label="Suggestions">
              <div className="ui-chips">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="ui-chip"
                    aria-pressed={title === s}
                    onClick={() => {
                      haptic('selection');
                      setTitle(s);
                      form.markDirty();
                      form.clearError('title');
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
        </FieldCard>
        <FieldCard title="Repeat every" footer="Fill in one or both. Whichever comes first counts.">
          <TextField
            big
            label="Distance"
            unit={distanceUnit()}
            name="interval_km"
            inputMode="numeric"
            enterKeyHint="next"
            placeholder={fmtNum(5000)}
            defaultValue={fieldValue(row?.interval_km, showDistance)}
            error={form.errors.interval_km}
            onChange={() => form.clearError('interval_km')}
          />
          <TextField big label="Time" unit="months" name="interval_months" inputMode="numeric" enterKeyHint="next" placeholder="6" defaultValue={row?.interval_months ?? ''} onChange={() => form.clearError('interval_km')} />
        </FieldCard>
        <FieldCard title="Last done">
          <TextField label="Date" name="last_done_date" type="date" max={today()} defaultValue={row?.last_done_date ?? ''} />
          <TextField label="Odometer" unit={distanceUnit()} name="last_done_odometer" inputMode="decimal" enterKeyHint="done" placeholder={fmtOdo(odometerOf(scope))} defaultValue={fieldValue(row?.last_done_odometer, showDistance)} />
        </FieldCard>
        <FieldCard>
          <TextArea label="Notes" name="notes" rows={1} autoCapitalize="sentences" placeholder="5W-30 synthetic" defaultValue={row?.notes ?? ''} />
        </FieldCard>
        {row && (
          <Button
            variant="destructive"
            fullWidth
            disabled={form.busy}
            onClick={() => {
              close();
              void act.deleteReminder(row);
            }}
          >
            Delete reminder
          </Button>
        )}
      </SheetForm>
    </>
  );
}

/** Mark a reminder done on a date and reading of your choice; both start at now. */
export function DoneForm({ scope, row }: { scope: VehicleScope; row: Reminder }) {
  const { close } = useShell();
  const act = useEntryActions();
  const form = useEntryForm();
  return (
    <>
      <SheetHead title="Mark done" />
      <SheetForm
        form={form}
        save="Mark done"
        what="mark it done"
        onSave={(f) =>
          form.run(async () => {
            await act.markDone(row, String(f.get('date')) || today(), readDistance(numOrNull(f.get('odometer')), odometerOf(scope)) ?? row.last_done_odometer ?? null);
            close();
          })
        }
      >
        <FieldCard>
          <TextField label="Date done" name="date" type="date" max={today()} defaultValue={today()} />
          <TextField big label="Odometer" unit={distanceUnit()} name="odometer" inputMode="decimal" enterKeyHint="done" defaultValue={fieldValue(odometerOf(scope), showDistance)} />
        </FieldCard>
      </SheetForm>
    </>
  );
}
