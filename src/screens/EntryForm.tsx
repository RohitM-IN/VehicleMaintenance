import { useState, type ReactNode } from 'react';
import { IconChevronDown } from '../components/icons';
import { fuelEfficiency } from '../lib/calc';
import { insertRow, updateRow } from '../lib/db';
import { currencySign, fmtKm, fmtMileage, fmtNum, fmtOdo, numOrNull, strOrNull, today } from '../lib/format';
import { distanceUnit, fieldValue, readDistance, readVolume, showDistance, showVolume, volumeUnit } from '../lib/units';
import { dueText } from '../lib/due';
import { SERVICE_CATEGORIES, type FuelLog, type ServiceLog } from '../lib/types';
import { Button, ChoiceField, FieldCard, Roll, Segmented, SheetHead, TextArea, TextField, Toggle, useToast } from '../ui';
import { SheetForm, useEntryForm } from './forms';
import { categoryLabel, odometerOf, reminderRows, useEntryActions, type VehicleScope } from './shared';
import { useShell, type EntryKind } from './shell';

/** Add a fill-up or a service from one sheet (what you typed in one is kept while you look at the other), or edit either. */
export function EntryForm({ scope, start, row }: { scope: VehicleScope; start: EntryKind; row?: FuelLog | ServiceLog }) {
  const [kind, setKind] = useState(start);
  const [seen, setSeen] = useState([start]);
  const show = (k: EntryKind) => {
    setKind(k);
    setSeen((s) => (s.includes(k) ? s : [...s, k]));
  };
  return (
    <>
      <SheetHead title={row ? (start === 'fuel' ? 'Edit fill-up' : 'Edit entry') : undefined}>
        {!row && (
          <Segmented
            label="What to add"
            value={kind}
            onChange={show}
            options={[
              { value: 'fuel', label: 'Fill-up' },
              { value: 'service', label: 'Service' },
            ]}
          />
        )}
      </SheetHead>
      {seen.includes('fuel') && <FuelFields scope={scope} log={row as FuelLog | undefined} hidden={kind !== 'fuel'} />}
      {seen.includes('service') && <ServiceFields scope={scope} log={row as ServiceLog | undefined} hidden={kind !== 'service'} />}
    </>
  );
}

/** Optional fields stay folded away on a new entry. */
function More({ label, open, children }: { label: string; open: boolean; children: ReactNode }) {
  const [shown, setShown] = useState(open);
  if (shown) return open ? <>{children}</> : <div className="ui-reveal">{children}</div>;
  return (
    <div className="ui-sheet-more">
      <Button variant="tertiary" trailingIcon={<IconChevronDown size={18} />} onClick={() => setShown(true)}>
        {label}
      </Button>
    </div>
  );
}

interface Draft {
  date: string;
  odometer: number | null;
  litres: number | null;
  full: boolean;
  left: number | null;
}

function FuelFields({ scope, log, hidden }: { scope: VehicleScope; log?: FuelLog; hidden: boolean }) {
  const { close, reload } = useShell();
  const act = useEntryActions();
  const toast = useToast();
  const form = useEntryForm();
  const [draft, setDraft] = useState<Draft>({
    date: log?.date ?? today(),
    odometer: log ? Number(log.odometer) : null,
    litres: log ? Number(log.litres) : null,
    full: log?.full_tank ?? true,
    left: log?.remaining_litres != null ? Number(log.remaining_litres) : null,
  });

  const read = (f: FormData) => ({
    date: String(f.get('date')) || today(),
    odometer: readDistance(numOrNull(f.get('odometer')), log?.odometer),
    litres: readVolume(numOrNull(f.get('litres')), log?.litres),
    full: f.get('full_tank') === 'on',
    left: readVolume(numOrNull(f.get('remaining_litres')), log?.remaining_litres),
  });

  const save = async (f: FormData) => {
    const d = read(f);
    const cost = numOrNull(f.get('total_cost'));
    if (
      !form.check({
        odometer: !(d.odometer !== null && d.odometer > 0) && 'Enter the reading',
        litres: !(d.litres !== null && d.litres > 0) && 'Enter the amount',
        total_cost: !(cost !== null && cost >= 0) && 'Enter the cost',
      })
    )
      return;
    const values = {
      vehicle_id: log?.vehicle_id ?? scope.vehicle.id,
      date: d.date,
      odometer: d.odometer!,
      litres: d.litres!,
      total_cost: cost!,
      full_tank: d.full,
      remaining_litres: d.left,
      station: strOrNull(f.get('station')),
      notes: strOrNull(f.get('notes')),
    };
    await form.run(async () => {
      if (log) await updateRow('fuel_logs', log.id, values);
      else await insertRow('fuel_logs', values);
      await reload();
      close();
      toast({ message: log ? 'Changes saved' : 'Fill-up saved' });
    });
  };

  return (
    <SheetForm form={form} save={log ? 'Save changes' : 'Save fill-up'} what="save the fill-up" onSave={save} onEdit={(f) => setDraft(read(f))} hidden={hidden} from={log ? undefined : 'left'}>
      <FieldCard>
        <TextField
          big
          label="Odometer"
          unit={distanceUnit()}
          name="odometer"
          inputMode="decimal"
          enterKeyHint="next"
          placeholder={fmtOdo(odometerOf(scope))}
          defaultValue={fieldValue(log?.odometer, showDistance)}
          error={form.errors.odometer}
          onChange={() => form.clearError('odometer')}
        />
        <TextField big label="Fuel" unit={volumeUnit()} name="litres" inputMode="decimal" enterKeyHint="next" placeholder="0" defaultValue={fieldValue(log?.litres, showVolume)} error={form.errors.litres} onChange={() => form.clearError('litres')} />
        <TextField
          big
          label="Cost"
          unit={currencySign()}
          name="total_cost"
          inputMode="decimal"
          enterKeyHint="done"
          placeholder="0"
          defaultValue={log?.total_cost ?? ''}
          error={form.errors.total_cost}
          onChange={() => form.clearError('total_cost')}
        />
      </FieldCard>
      <LiveMileage scope={scope} draft={draft} id={log?.id} />
      <FieldCard>
        <TextField label="Date" name="date" type="date" defaultValue={log?.date ?? today()} />
        <Toggle label="Filled to full tank" description="Needed to work out mileage" name="full_tank" defaultChecked={log?.full_tank ?? true} />
      </FieldCard>
      <More label="Station, notes and more" open={!!log}>
        <FieldCard>
          <TextField
            label="Fuel left before filling"
            hint="From the dashboard display"
            unit={volumeUnit()}
            name="remaining_litres"
            inputMode="decimal"
            enterKeyHint="next"
            placeholder="Optional"
            defaultValue={fieldValue(log?.remaining_litres, showVolume)}
          />
          <TextField label="Station" name="station" autoCapitalize="words" enterKeyHint="next" placeholder="Optional" defaultValue={log?.station ?? ''} />
          <TextArea label="Notes" name="notes" rows={1} autoCapitalize="sentences" placeholder="Optional" defaultValue={log?.notes ?? ''} />
        </FieldCard>
      </More>
      {log && (
        <Button
          variant="destructive"
          fullWidth
          disabled={form.busy}
          onClick={() => {
            close();
            void act.deleteFuel(log);
          }}
        >
          Delete fill-up
        </Button>
      )}
    </SheetForm>
  );
}

/** Works out this tank's mileage while you type, and points out a reading that doesn't fit the entries around it. */
function LiveMileage({ scope, draft, id }: { scope: VehicleScope; draft: Draft; id?: string }) {
  const { odometer, litres, date, full, left } = draft;
  let title: ReactNode = 'Mileage';
  let text = 'Add odometer and fuel to see it';
  let share = 0;
  if (odometer && litres) {
    const others = scope.fuel.filter((f) => f.id !== id);
    const before = Math.max(0, ...others.filter((f) => f.date < date).map((f) => Number(f.odometer)));
    const after = Math.min(Infinity, ...others.filter((f) => f.date > date).map((f) => Number(f.odometer)));
    const key = id ?? 'draft';
    const rows = fuelEfficiency([...others, { id: key, vehicle_id: scope.vehicle.id, date, odometer, litres, total_cost: 0, full_tank: full, remaining_litres: left }]);
    const me = rows.find((r) => r.id === key)!;
    if (odometer < before || odometer > after) {
      title = 'Check the reading';
      text = odometer < before ? `Your last one was ${fmtKm(before)}` : `A later one was ${fmtKm(after)}`;
    } else if (me.efficiency !== null) {
      title = <Roll text={fmtMileage(me.efficiency)} />;
      text = `${fmtKm(me.distance ?? 0)} since the last ${full ? 'full tank' : 'fill-up'}`;
      share = me.efficiency / (Math.max(...rows.map((r) => r.efficiency ?? 0)) * 1.1);
    } else if (full) {
      title = 'First full tank';
      text = 'Mileage starts from your next one';
    } else {
      title = 'Partial fill';
      text = 'Counted with your next full tank';
    }
  }
  return (
    <div className="live" aria-live="polite">
      <div>
        <b>{title}</b>
        <span>{text}</span>
      </div>
      <span className="live-bar" aria-hidden="true">
        <i style={{ width: `${Math.round(share * 100)}%` }} />
      </span>
    </div>
  );
}

function ServiceFields({ scope, log, hidden }: { scope: VehicleScope; log?: ServiceLog; hidden: boolean }) {
  const { close, reload } = useShell();
  const act = useEntryActions();
  const toast = useToast();
  const form = useEntryForm();
  // Frozen on opening: the list must not reorder while the form is being filled in.
  const [reminders] = useState(() => reminderRows(scope));

  const save = async (f: FormData) => {
    const cost = numOrNull(f.get('cost'));
    if (!form.check({ title: !strOrNull(f.get('title')) && 'Say what was done', cost: !(cost !== null && cost >= 0) && 'Enter the cost' })) return;
    const values = {
      vehicle_id: log?.vehicle_id ?? scope.vehicle.id,
      date: String(f.get('date')) || today(),
      odometer: readDistance(numOrNull(f.get('odometer')), log?.odometer),
      category: String(f.get('category') ?? 'service'),
      title: String(f.get('title')).trim(),
      cost: cost!,
      vendor: strOrNull(f.get('vendor')),
      notes: strOrNull(f.get('notes')),
    };
    const completes = f.getAll('completes').map(String);
    await form.run(async () => {
      if (log) await updateRow('service_logs', log.id, values);
      else await insertRow('service_logs', values);
      // Restart the interval of every reminder this job takes care of.
      for (const id of completes) {
        await updateRow('reminders', id, { last_done_date: values.date, last_done_odometer: values.odometer ?? odometerOf(scope) });
      }
      await reload();
      close();
      toast({ message: log ? 'Changes saved' : 'Service saved' });
    });
  };

  return (
    <SheetForm form={form} save={log ? 'Save changes' : 'Save service'} what="save the entry" onSave={save} hidden={hidden} from={log ? undefined : 'right'}>
      <FieldCard>
        <TextField
          stack
          big
          label="What was done"
          name="title"
          autoCapitalize="sentences"
          enterKeyHint="next"
          placeholder={`${fmtNum(10000)} ${distanceUnit()} service`}
          defaultValue={log?.title ?? ''}
          error={form.errors.title}
          onChange={() => form.clearError('title')}
        />
        <TextField big label="Cost" unit={currencySign()} name="cost" inputMode="decimal" enterKeyHint="next" placeholder="0" defaultValue={log?.cost ?? ''} error={form.errors.cost} onChange={() => form.clearError('cost')} />
      </FieldCard>
      <FieldCard>
        <ChoiceField
          label="Category"
          name="category"
          defaultValue={log?.category ?? 'service'}
          // A category from an older backup stays selectable instead of silently changing.
          options={[...new Set([...SERVICE_CATEGORIES, ...(log ? [log.category] : [])])].map((c) => ({ value: c, label: categoryLabel(c) }))}
        />
      </FieldCard>
      <FieldCard>
        <TextField label="Date" name="date" type="date" defaultValue={log?.date ?? today()} />
        <TextField label="Odometer" unit={distanceUnit()} name="odometer" inputMode="decimal" enterKeyHint="done" placeholder={fmtOdo(odometerOf(scope))} defaultValue={fieldValue(log?.odometer, showDistance)} />
      </FieldCard>
      {!log && reminders.length > 0 && (
        <FieldCard title="Also mark as done" footer="Restarts the reminder from this date and odometer.">
          {reminders.map(({ r, s }) => (
            <Toggle key={r.id} label={r.title} description={dueText(s)} name="completes" value={r.id} />
          ))}
        </FieldCard>
      )}
      <More label="Garage and notes" open={!!log}>
        <FieldCard>
          <TextField label="Garage" name="vendor" autoCapitalize="words" enterKeyHint="next" placeholder="Optional" defaultValue={log?.vendor ?? ''} />
          <TextArea label="Notes" name="notes" rows={1} autoCapitalize="sentences" placeholder="Optional" defaultValue={log?.notes ?? ''} />
        </FieldCard>
      </More>
      {log && (
        <Button
          variant="destructive"
          fullWidth
          disabled={form.busy}
          onClick={() => {
            close();
            void act.deleteService(log);
          }}
        >
          Delete entry
        </Button>
      )}
    </SheetForm>
  );
}
