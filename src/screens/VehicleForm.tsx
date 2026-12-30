import { useState } from 'react';
import { IconCar, IconCheck } from '../components/icons';
import { deleteRow, insertRow, updateRow } from '../lib/db';
import { numOrNull, strOrNull } from '../lib/format';
import { distanceUnit, fieldValue, readDistance, showDistance } from '../lib/units';
import type { Vehicle } from '../lib/types';
import { Banner, Button, ChoiceField, FieldCard, ListGroup, Row, SheetBody, SheetHead, TextField, Toggle, haptic, useToast } from '../ui';
import { SheetForm, useEntryForm } from './forms';
import { SheetDetail, plural, round, vehicleLine } from './shared';
import { useShell } from './shell';

const FUEL_TYPES = [
  { value: 'petrol', label: 'Petrol' },
  { value: 'diesel', label: 'Diesel' },
  { value: 'cng', label: 'CNG' },
  { value: 'electric', label: 'Electric' },
  { value: 'hybrid', label: 'Hybrid' },
];

/** Add or edit a vehicle. Deleting is irreversible (it takes its entries with it), so it asks, and names the cost. */
export function VehicleForm({
  row,
  entryCount,
  onCreated,
}: {
  row?: Vehicle;
  /** Fuel + service + reminder entries on the vehicle being edited. */
  entryCount: number;
  /** Called with the new vehicle's id so it becomes the selected one. */
  onCreated: (id: string) => void;
}) {
  const { close, reload } = useShell();
  const toast = useToast();
  const form = useEntryForm();
  const [confirming, setConfirming] = useState(false);

  const save = async (f: FormData) => {
    const start = readDistance(numOrNull(f.get('start_odometer')), row?.start_odometer);
    const year = numOrNull(f.get('year'));
    const typedYear = strOrNull(f.get('year'));
    if (
      !form.check({
        name: !strOrNull(f.get('name')) && 'Give it a name',
        year: !!typedYear && !(year !== null && Number.isInteger(year) && year >= 1886 && year <= 2100) && 'Four digits, such as 2019',
        start_odometer: !(start !== null && start >= 0) && 'Enter the reading',
      })
    )
      return;
    const values = {
      name: String(f.get('name')).trim(),
      make: strOrNull(f.get('make')),
      model: strOrNull(f.get('model')),
      year,
      plate: strOrNull(f.get('plate')),
      fuel_type: String(f.get('fuel_type')),
      start_odometer: start!,
      archived: f.get('archived') === 'on',
    };
    await form.run(async () => {
      if (row) {
        await updateRow('vehicles', row.id, values);
        await reload();
      } else {
        const created = await insertRow('vehicles', values);
        await reload();
        onCreated(created.id);
      }
      close();
      toast({ message: row ? 'Changes saved' : `${values.name} added` });
    });
  };

  if (confirming && row) return <ConfirmDelete row={row} entryCount={entryCount} onKeep={() => setConfirming(false)} />;

  return (
    <>
      <SheetHead title={row ? 'Edit vehicle' : 'Add vehicle'} />
      <SheetForm form={form} save={row ? 'Save changes' : 'Add vehicle'} what="save the vehicle" onSave={save}>
        <FieldCard>
          <TextField stack big label="Name" name="name" autoCapitalize="words" enterKeyHint="next" placeholder="Family car" defaultValue={row?.name ?? ''} error={form.errors.name} onChange={() => form.clearError('name')} />
        </FieldCard>
        <FieldCard>
          <TextField label="Make" name="make" autoCapitalize="words" enterKeyHint="next" placeholder="Honda" defaultValue={row?.make ?? ''} />
          <TextField label="Model" name="model" autoCapitalize="words" enterKeyHint="next" placeholder="City" defaultValue={row?.model ?? ''} />
          <TextField label="Year" name="year" inputMode="numeric" enterKeyHint="next" placeholder="2019" defaultValue={row?.year ?? ''} error={form.errors.year} onChange={() => form.clearError('year')} />
          <TextField label="Registration" name="plate" autoCapitalize="characters" enterKeyHint="next" placeholder="KA01AB1234" defaultValue={row?.plate ?? ''} />
        </FieldCard>
        <FieldCard>
          <ChoiceField label="Fuel" name="fuel_type" options={FUEL_TYPES} defaultValue={row?.fuel_type ?? 'petrol'} />
        </FieldCard>
        <FieldCard footer="The reading when you start tracking.">
          <TextField
            big
            label="Odometer"
            unit={distanceUnit()}
            name="start_odometer"
            inputMode="decimal"
            enterKeyHint="done"
            placeholder="0"
            defaultValue={fieldValue(row?.start_odometer, showDistance)}
            error={form.errors.start_odometer}
            onChange={() => form.clearError('start_odometer')}
          />
        </FieldCard>
        {row && (
          <>
            <FieldCard>
              <Toggle label="Archived" description="Sold or no longer used. Hidden from the vehicle list." name="archived" defaultChecked={row.archived} />
            </FieldCard>
            <Button
              variant="destructive"
              fullWidth
              disabled={form.busy}
              onClick={() => {
                haptic('warning');
                setConfirming(true);
              }}
            >
              Delete vehicle
            </Button>
          </>
        )}
      </SheetForm>
    </>
  );
}

function ConfirmDelete({ row, entryCount, onKeep }: { row: Vehicle; entryCount: number; onKeep: () => void }) {
  const { close, reload } = useShell();
  const toast = useToast();
  const [busy, setBusy] = useState<'archive' | 'delete' | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const run = async (what: 'archive' | 'delete', work: () => Promise<void>, after: () => void) => {
    setBusy(what);
    setFailure(null);
    try {
      await work();
      await reload();
      close();
      after();
    } catch (e) {
      setFailure((e as Error).message);
      setBusy(null);
    }
  };
  const setArchived = (archived: boolean) => updateRow('vehicles', row.id, { archived });

  return (
    <SheetDetail
      media={round(<IconCar />)}
      title={`Delete ${row.name}?`}
      note={entryCount ? `This vehicle and its ${plural(entryCount, 'entry', 'entries')} will be deleted. This can't be undone.` : 'This vehicle has no entries yet.'}
      actions={
        <>
          {!row.archived && (
            <Button
              loading={busy === 'archive'}
              disabled={busy !== null}
              onClick={() =>
                run('archive', () => setArchived(true), () =>
                  toast({ message: `${row.name} archived`, action: { label: 'Undo', onPress: async () => { await setArchived(false); await reload(); } } })
                )
              }
            >
              Archive instead
            </Button>
          )}
          <Button variant="secondary" disabled={busy !== null} onClick={onKeep}>
            Keep
          </Button>
          <Button variant="destructive" loading={busy === 'delete'} disabled={busy !== null} onClick={() => run('delete', () => deleteRow('vehicles', row.id), () => toast({ message: `${row.name} deleted` }))}>
            Delete
          </Button>
        </>
      }
    >
      {failure && <Banner tone="error">That didn't work. {failure}</Banner>}
    </SheetDetail>
  );
}

/** Switch between vehicles, or add one. */
export function VehiclePicker({ vehicles, selectedId, onSelect }: { vehicles: Vehicle[]; selectedId: string | null; onSelect: (id: string) => void }) {
  const { open, close } = useShell();
  return (
    <>
      <SheetHead title="Vehicles" />
      <SheetBody>
        <ListGroup label="Your vehicles">
          {vehicles.map((v) => (
            <Row
              key={v.id}
              icon={<IconCar />}
              title={v.name}
              subtitle={vehicleLine(v) ?? undefined}
              trailing={
                v.id === selectedId ? (
                  <span className="ui-row-check">
                    <IconCheck size={18} />
                    <span className="ui-sr-only">Selected</span>
                  </span>
                ) : undefined
              }
              haptic="selection"
              onPress={() => {
                onSelect(v.id);
                close();
              }}
            />
          ))}
        </ListGroup>
        <Button variant="secondary" fullWidth onClick={() => open({ view: 'vehicle' })}>
          Add vehicle
        </Button>
      </SheetBody>
    </>
  );
}
