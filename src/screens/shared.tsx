import { useState, type ReactNode } from 'react';
import { IconDrop, IconFuel, IconHammer, IconReceipt, IconShield, IconSparkle, IconTag, IconTrash, IconTyre, IconWrench, IconCheck } from '../components/icons';
import { currentOdometer, reminderProgress, reminderStatus, type FuelRow, type ReminderStatus } from '../lib/calc';
import { deleteRow, restoreAll, updateRow } from '../lib/db';
import { dueDate, dueDistance, dueText } from '../lib/due';
import { fmtCost, fmtKm, fmtMileage, fmtRate, fmtShortDate, fmtVolume, today } from '../lib/format';
import { perVolume, volumeName } from '../lib/units';
import type { AllData, FuelLog, Reminder, ServiceLog, Vehicle } from '../lib/types';
import { Banner, Button, DetailBody, DetailHead, Ring, Row, SheetBody, SheetHead, useCompletion, useSheet, useToast, type DetailProps, type RingTone, type RowProps } from '../ui';
import { useShell, type Removal } from './shell';

/** Everything a vehicle-scoped screen needs. */
export interface VehicleScope {
  vehicle: Vehicle;
  fuel: FuelLog[];
  service: ServiceLog[];
  reminders: Reminder[];
}

export const EMPTY_DATA: AllData = { vehicles: [], fuel_logs: [], service_logs: [], reminders: [] };

export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const categoryLabel = (c: string) => (c === 'tax/registration' ? 'Tax' : c.charAt(0).toUpperCase() + c.slice(1));
/** "2019 Honda City · KA01AB1234" style line, or null. */
export const vehicleLine = (v: Vehicle) => [[v.make, v.model].filter(Boolean).join(' '), v.plate].filter(Boolean).join(' · ') || null;

const CATEGORY_ICON: Record<string, (p: { size?: number }) => ReactNode> = {
  fuel: IconFuel,
  service: IconWrench,
  repair: IconHammer,
  tyres: IconTyre,
  insurance: IconShield,
  'tax/registration': IconReceipt,
  cleaning: IconSparkle,
};
export function CategoryIcon({ category, size = 20 }: { category: string; size?: number }) {
  const Icon = CATEGORY_ICON[category] ?? IconTag;
  return <Icon size={size} />;
}

function reminderCategory(title: string): string {
  if (/insur/i.test(title)) return 'insurance';
  if (/tyre|tire|wheel/i.test(title)) return 'tyres';
  if (/tax|regis|pollution|puc|fitness/i.test(title)) return 'tax/registration';
  return 'service';
}

/* ---------------------------------------------------------------- deleting, marking done */

const REMOVAL_TEXT: Record<Removal['table'], { ask: string; done: string }> = {
  fuel_logs: { ask: 'Delete this fill-up?', done: 'Fill-up deleted' },
  service_logs: { ask: 'Delete this entry?', done: 'Entry deleted' },
  reminders: { ask: 'Delete this reminder?', done: 'Reminder deleted' },
};

function removalFacts(x: Removal): Pick<DetailProps, 'media' | 'subtitle'> {
  if (x.table === 'fuel_logs') return { media: round(<IconFuel />), subtitle: `${fmtShortDate(x.row.date)} · ${fmtCost(Number(x.row.total_cost))}` };
  if (x.table === 'service_logs') return { media: round(<CategoryIcon category={x.row.category} />), subtitle: `${x.row.title} · ${fmtShortDate(x.row.date)}` };
  return { media: round(<CategoryIcon category={reminderCategory(x.row.title)} />), subtitle: x.row.title };
}

/**
 * Asks before deleting an entry, then offers Undo for 5 s as well.
 * Undo upserts the same row back by id.
 */
export function DeleteEntry({ removal }: { removal: Removal }) {
  const { close, keep, reload } = useShell();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const { table, row } = removal;
  const { ask, done } = REMOVAL_TEXT[table];

  const remove = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await deleteRow(table, row.id);
    } catch (e) {
      setFailure((e as Error).message);
      setBusy(false);
      return;
    }
    close();
    await reload();
    toast({
      message: done,
      action: {
        label: 'Undo',
        onPress: async () => {
          await restoreAll({ ...EMPTY_DATA, [table]: [row] });
          await reload();
        },
      },
    });
  };

  return (
    <SheetDetail
      title={ask}
      {...removalFacts(removal)}
      actions={
        <>
          <Button variant="secondary" disabled={busy} onClick={keep}>
            Keep
          </Button>
          <Button variant="destructive" loading={busy} disabled={busy} onClick={() => void remove()}>
            Delete
          </Button>
        </>
      }
    >
      {failure && <Banner tone="error">Couldn't delete it. {failure}</Banner>}
    </SheetDetail>
  );
}

/** Strips the figures the app works out, so Undo writes back exactly the stored row. */
const storedFuel = ({ efficiency: _e, distance: _d, ...row }: FuelLog & Partial<FuelRow>): FuelLog => row;

/** Delete (asks first) and mark-done, each with its toast and Undo. */
export function useEntryActions() {
  const { reload, scope, askDelete } = useShell();
  const toast = useToast();
  const celebrate = useCompletion();
  return {
    deleteFuel: (r: FuelLog) => askDelete({ table: 'fuel_logs', row: storedFuel(r) }),
    deleteService: (r: ServiceLog) => askDelete({ table: 'service_logs', row: r }),
    deleteReminder: (r: Reminder) => askDelete({ table: 'reminders', row: r }),
    /** Stamps a date and reading on a reminder (now, by default), plays the completion moment, and offers Undo. */
    markDone: async (r: Reminder, date = today(), odometer = scope ? odometerOf(scope) : null) => {
      const previous = { last_done_date: r.last_done_date ?? null, last_done_odometer: r.last_done_odometer ?? null };
      await updateRow('reminders', r.id, { last_done_date: date, last_done_odometer: odometer });
      await reload();
      celebrate();
      toast({
        message: `${r.title} done`,
        action: {
          label: 'Undo',
          onPress: async () => {
            await updateRow('reminders', r.id, previous);
            await reload();
          },
        },
      });
    },
  };
}

/* ---------------------------------------------------------------- reminders */

export const odometerOf = (s: VehicleScope) => currentOdometer(s.vehicle, s.fuel, s.service);

export interface StatusRow {
  r: Reminder;
  s: ReminderStatus;
}

const ORDER = { overdue: 0, soon: 1, ok: 2, unknown: 3 } as const;

/** Reminders with their status, most urgent first: by state, then by how much of the interval is used. */
export function reminderRows(scope: VehicleScope): StatusRow[] {
  const odo = odometerOf(scope);
  const t = today();
  const used = (x: StatusRow) => {
    const left = [x.s.remainingDays, x.s.remainingKm === null ? null : x.s.remainingKm / 40].filter((v): v is number => v !== null);
    return left.length ? Math.min(...left) : 0;
  };
  return scope.reminders
    .map((r) => ({ r, s: reminderStatus(r, odo, t) }))
    .sort((a, b) => ORDER[a.s.state] - ORDER[b.s.state] || used(a) - used(b) || a.r.title.localeCompare(b.r.title));
}

const TONE: Record<ReminderStatus['state'], RingTone> = { overdue: 'overdue', soon: 'soon', ok: 'ok', unknown: 'none' };
export const STATE_LABEL: Record<ReminderStatus['state'], string> = { overdue: 'Overdue', soon: 'Due soon', ok: 'On track', unknown: 'Not started' };

function ReminderRing({ r, s }: StatusRow) {
  const oil = /oil|cool|fluid/i.test(r.title);
  return (
    <Ring value={reminderProgress(r, s)?.value ?? 0} tone={TONE[s.state]}>
      {oil ? <IconDrop size={19} /> : <CategoryIcon category={reminderCategory(r.title)} size={19} />}
    </Ring>
  );
}

/** A reminder in a list: ring, due line, and Done once it is overdue. Swipe right marks it done, left asks to delete. */
export function ReminderRow({ r, s, selected, onPress }: StatusRow & Pick<RowProps, 'selected' | 'onPress'>) {
  const shell = useShell();
  const act = useEntryActions();
  return (
    <Row
      media={<ReminderRing r={r} s={s} />}
      title={r.title}
      subtitle={dueText(s)}
      tone={s.state === 'overdue' || s.state === 'soon' ? s.state : undefined}
      selected={selected}
      onPress={onPress ?? (() => shell.show('reminder', r.id))}
      action={
        s.state === 'overdue' ? (
          <Button variant="action" aria-label={`Mark ${r.title} done`} onClick={() => void act.markDone(r)}>
            Done
          </Button>
        ) : undefined
      }
      menu={[
        { label: 'Mark done today', onSelect: () => void act.markDone(r) },
        { label: 'Edit', onSelect: () => shell.open({ view: 'reminder', row: r }) },
        { label: 'Delete', destructive: true, onSelect: () => act.deleteReminder(r) },
      ]}
      swipe={{
        leading: { label: 'Done', icon: <IconCheck size={20} />, tone: 'positive', onCommit: () => act.markDone(r) },
        trailing: { label: 'Delete', icon: <IconTrash size={20} />, tone: 'destructive', onCommit: () => act.deleteReminder(r) },
      }}
    />
  );
}

/** Edit and Delete for a fill-up or service, as a long-press menu and a swipe. */
export function entryRowActions(edit: () => void, remove: () => void): Pick<RowProps, 'menu' | 'swipe'> {
  return {
    menu: [
      { label: 'Edit', onSelect: edit },
      { label: 'Delete', destructive: true, onSelect: remove },
    ],
    swipe: { trailing: { label: 'Delete', icon: <IconTrash size={20} />, tone: 'destructive', onCommit: remove } },
  };
}

/* ---------------------------------------------------------------- details, for the sheet and the side panel */

export const round = (icon: ReactNode) => <span className="ui-row-icon">{icon}</span>;
const facts = (rows: [string, string | null | undefined | false][]) => rows.filter((r): r is [string, string] => !!r[1]).map(([label, value]) => ({ label, value }));

/** Builds what a detail sheet or panel shows for one entry. */
export function useDetails() {
  const shell = useShell();
  const act = useEntryActions();
  const buttons = (edit: () => void, remove: () => void, done?: () => void) => (
    <>
      {done && (
        <Button variant="primary" onClick={done}>
          Mark done
        </Button>
      )}
      <Button variant="secondary" onClick={edit}>
        Edit
      </Button>
      <Button variant="destructive" onClick={remove}>
        Delete
      </Button>
    </>
  );
  return {
    fuel: (r: FuelRow): DetailProps => ({
      media: round(<IconFuel />),
      title: 'Fill-up',
      subtitle: [fmtShortDate(r.date), r.station].filter(Boolean).join(' · '),
      note: r.notes,
      items: facts([
        ['Mileage', r.efficiency !== null ? fmtMileage(r.efficiency) : r.full_tank ? 'Starts here' : 'Partial fill'],
        ['Distance', r.distance !== null && r.distance > 0 && fmtKm(r.distance)],
        ['Fuel', fmtVolume(Number(r.litres))],
        ['Cost', fmtCost(Number(r.total_cost))],
        [`Per ${volumeName()}`, Number(r.litres) > 0 && fmtRate(perVolume(Number(r.total_cost), Number(r.litres)))],
        ['Odometer', fmtKm(Number(r.odometer))],
        ['Left before filling', r.remaining_litres != null && fmtVolume(Number(r.remaining_litres))],
      ]),
      actions: buttons(() => shell.open({ view: 'fuel', row: storedFuel(r) }), () => act.deleteFuel(r)),
    }),
    service: (r: ServiceLog): DetailProps => ({
      media: round(<CategoryIcon category={r.category} />),
      title: r.title,
      subtitle: [fmtShortDate(r.date), r.vendor].filter(Boolean).join(' · '),
      note: r.notes,
      items: facts([
        ['Cost', fmtCost(Number(r.cost))],
        ['Category', categoryLabel(r.category)],
        ['Odometer', r.odometer != null && fmtKm(Number(r.odometer))],
      ]),
      actions: buttons(() => shell.open({ view: 'service', row: r }), () => act.deleteService(r)),
    }),
    reminder: ({ r, s }: StatusRow): DetailProps => ({
      media: <ReminderRing r={r} s={s} />,
      title: r.title,
      subtitle: STATE_LABEL[s.state],
      note: r.notes,
      items: facts([
        ['Distance', dueDistance(s)],
        ['Date', dueDate(s)],
        ['Every', [r.interval_km && fmtKm(Number(r.interval_km)), r.interval_months && plural(Number(r.interval_months), 'month')].filter(Boolean).join(' or ')],
        ['Last done', r.last_done_date ? fmtShortDate(r.last_done_date) : 'Not recorded'],
        ['Last done at', r.last_done_odometer != null && fmtKm(Number(r.last_done_odometer))],
      ]),
      actions: buttons(() => shell.open({ view: 'reminder', row: r }), () => act.deleteReminder(r), () => shell.open({ view: 'done', row: r })),
    }),
  };
}

/** Details as the whole content of a sheet: an entry on phones, or a question with its answers as the actions. */
export function SheetDetail({ media, title, subtitle, children, ...body }: DetailProps & { children?: ReactNode }) {
  const { titleId } = useSheet();
  return (
    <>
      <SheetHead>
        <DetailHead titleId={titleId} media={media} title={title} subtitle={subtitle} />
      </SheetHead>
      <SheetBody>
        <DetailBody {...body} />
        {children}
      </SheetBody>
    </>
  );
}
