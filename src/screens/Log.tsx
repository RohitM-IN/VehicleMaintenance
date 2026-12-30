import { useMemo, useState } from 'react';
import { IconFuel, IconWrench } from '../components/icons';
import { averageEfficiency, fuelEfficiency, type FuelRow } from '../lib/calc';
import { fmtCost, fmtFixed, fmtFuel, fmtKm, fmtMileage, fmtMoney, fmtMonth, fmtOdo, fmtRate, fmtRelDate, fmtShortDate, fmtVolume } from '../lib/format';
import { economyUnit, perVolume, showEconomy, useUnits, volumeName } from '../lib/units';
import { SERVICE_CATEGORIES, type ServiceLog } from '../lib/types';
import { Button, DataTable, EmptyState, Fade, HeroTitle, Inspector, Level, ListGroup, Row, Screen, Segmented, haptic, useHasInspector, useIsDesktop, useIsWide, type Column } from '../ui';
import { CategoryIcon, categoryLabel, entryRowActions, plural, useDetails, useEntryActions, type VehicleScope } from './shared';
import { useShell } from './shell';

/** Rows shown at a time. Long histories mount in pieces so switching to Log stays instant. */
const PAGE = 25;

const newestFirst = <T extends { date: string; odometer?: number | null }>(a: T, b: T) => b.date.localeCompare(a.date) || Number(b.odometer ?? 0) - Number(a.odometer ?? 0);
const sum = <T,>(rows: T[], of: (r: T) => number) => rows.reduce((t, r) => t + of(r), 0);

/** Consecutive rows with the same key, in order. */
function groupBy<T>(rows: T[], key: (r: T) => string) {
  const out: { key: string; rows: T[] }[] = [];
  for (const r of rows) {
    const k = key(r);
    if (out[out.length - 1]?.key === k) out[out.length - 1].rows.push(r);
    else out.push({ key: k, rows: [r] });
  }
  return out;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fuelColumns = (): Column<FuelRow>[] => [
  { key: 'date', label: 'Date', strong: true, render: (r) => fmtShortDate(r.date), sort: (r) => r.date },
  { key: 'odo', label: 'Odometer', numeric: true, render: (r) => fmtOdo(Number(r.odometer)), sort: (r) => Number(r.odometer) },
  { key: 'litres', label: `${capital(volumeName())}s`, numeric: true, render: (r) => fmtFuel(Number(r.litres)), sort: (r) => Number(r.litres) },
  { key: 'cost', label: 'Cost', numeric: true, render: (r) => fmtCost(Number(r.total_cost)), sort: (r) => Number(r.total_cost) },
  { key: 'ppl', label: `Per ${volumeName()}`, numeric: true, render: (r) => (Number(r.litres) > 0 ? fmtRate(perVolume(Number(r.total_cost), Number(r.litres))) : '–'), sort: (r) => Number(r.total_cost) / (Number(r.litres) || 1) },
  { key: 'eff', label: economyUnit(), numeric: true, strong: true, render: (r) => (r.efficiency !== null ? fmtFixed(showEconomy(r.efficiency)) : r.full_tank ? '–' : 'Partial'), sort: (r) => (r.efficiency !== null ? showEconomy(r.efficiency) : -1) },
];
const SERVICE_COLUMNS: Column<ServiceLog>[] = [
  { key: 'date', label: 'Date', render: (r) => fmtShortDate(r.date), sort: (r) => r.date },
  { key: 'title', label: 'Entry', strong: true, render: (r) => r.title, sort: (r) => r.title },
  { key: 'cat', label: 'Category', render: (r) => categoryLabel(r.category), sort: (r) => r.category },
  { key: 'vendor', label: 'Garage', render: (r) => r.vendor ?? '–', sort: (r) => r.vendor ?? '' },
  { key: 'odo', label: 'Odometer', numeric: true, render: (r) => (r.odometer != null ? fmtOdo(Number(r.odometer)) : '–'), sort: (r) => Number(r.odometer ?? 0) },
  { key: 'cost', label: 'Cost', numeric: true, render: (r) => fmtCost(Number(r.cost)), sort: (r) => Number(r.cost) },
];
const BY_DATE = { key: 'date', dir: 'desc' } as const;

/** One history for everything you've logged: cards by month or year, or a sortable table on desktop. */
export default function Log({ scope }: { scope: VehicleScope }) {
  const shell = useShell();
  const act = useEntryActions();
  const details = useDetails();
  const wide = useIsWide();
  const desktop = useIsDesktop();
  const inspector = useHasInspector();
  const panel = desktop ? inspector : wide;
  const kind = shell.logKind;
  const units = useUnits();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the columns name and convert to the current units
  const columns = useMemo(fuelColumns, [units]);
  const [category, setCategory] = useState('all');
  const [limit, setLimit] = useState(PAGE);

  const fuel = fuelEfficiency(scope.fuel);
  const avg = averageEfficiency(fuel);
  const best = Math.max(0, ...fuel.map((r) => r.efficiency ?? 0)) * 1.1;
  const fuelRows = fuel.sort(newestFirst);
  const present = SERVICE_CATEGORIES.filter((c) => scope.service.some((s) => s.category === c));
  // A filter whose last entry was deleted falls back to everything.
  const filter = (present as string[]).includes(category) ? category : 'all';
  const serviceRows = scope.service.filter((s) => filter === 'all' || s.category === filter).sort(newestFirst);

  const isFuel = kind === 'fuel';
  const count = isFuel ? fuelRows.length : serviceRows.length;
  const fuelPick = panel && isFuel ? (fuelRows.find((r) => r.id === shell.selected) ?? fuelRows[0]) : undefined;
  const servicePick = panel && !isFuel ? (serviceRows.find((r) => r.id === shell.selected) ?? serviceRows[0]) : undefined;
  const picked = fuelPick?.id ?? servicePick?.id ?? null;
  const fuelActions = (r: FuelRow) => entryRowActions(() => shell.open({ view: 'fuel', row: r }), () => act.deleteFuel(r));
  const serviceActions = (r: ServiceLog) => entryRowActions(() => shell.open({ view: 'service', row: r }), () => act.deleteService(r));

  const sub = isFuel
    ? [plural(count, 'fill-up'), avg && `${fmtMileage(avg)} average`]
    : [plural(count, 'entry', 'entries'), count > 0 && fmtMoney(sum(serviceRows, (r) => Number(r.cost)))];

  const cards = isFuel
    ? groupBy(fuelRows.slice(0, limit), (r) => r.date.slice(0, 7)).map((g) => (
        <ListGroup
          key={g.key}
          live
          title={fmtMonth(g.key)}
          aside={fmtMoney(sum(fuelRows.filter((r) => r.date.startsWith(g.key)), (r) => Number(r.total_cost)))}
        >
          {g.rows.map((r) => (
            <Row
              key={r.id}
              media={<Level value={r.efficiency !== null && best ? r.efficiency / best : 0} />}
              title={fmtRelDate(r.date)}
              subtitle={`${fmtVolume(Number(r.litres))} · ${fmtKm(Number(r.odometer))}`}
              value={fmtCost(Number(r.total_cost))}
              note={r.efficiency !== null ? fmtMileage(r.efficiency) : r.full_tank ? undefined : 'Partial'}
              selected={r.id === picked}
              onPress={() => shell.show('fuel', r.id)}
              {...fuelActions(r)}
            />
          ))}
        </ListGroup>
      ))
    : groupBy(serviceRows.slice(0, limit), (r) => r.date.slice(0, 4)).map((g) => (
        <ListGroup key={g.key} live title={g.key} aside={fmtMoney(sum(serviceRows.filter((r) => r.date.startsWith(g.key)), (r) => Number(r.cost)))}>
          {g.rows.map((r) => (
            <Row
              key={r.id}
              icon={<CategoryIcon category={r.category} />}
              title={r.title}
              subtitle={[fmtRelDate(r.date), r.odometer != null && fmtKm(Number(r.odometer))].filter(Boolean).join(' · ')}
              value={fmtCost(Number(r.cost))}
              note={categoryLabel(r.category)}
              selected={r.id === picked}
              onPress={() => shell.show('service', r.id)}
              {...serviceActions(r)}
            />
          ))}
        </ListGroup>
      ));

  const table = isFuel ? (
    <DataTable key="fuel" label="Fill-ups" columns={columns} rows={fuelRows} rowKey={(r) => r.id} selectedId={picked} onSelect={(r) => shell.show('fuel', r.id)} menu={(r) => fuelActions(r).menu!} defaultSort={BY_DATE} />
  ) : (
    <DataTable key="service" label="Service entries" columns={SERVICE_COLUMNS} rows={serviceRows} rowKey={(r) => r.id} selectedId={picked} onSelect={(r) => shell.show('service', r.id)} menu={(r) => serviceActions(r).menu!} defaultSort={BY_DATE} />
  );

  return (
    <Screen
      top={shell.topBar}
      banners={shell.banners}
      hero={
        <HeroTitle title="Log" sub={sub.filter(Boolean).join(' · ')}>
          <Segmented
            tone="hero"
            label="Log type"
            value={kind}
            onChange={(k) => {
              shell.setLogKind(k);
              shell.select(null);
              setLimit(PAGE);
            }}
            options={[
              { value: 'fuel', label: 'Fuel' },
              { value: 'service', label: 'Service' },
            ]}
          />
        </HeroTitle>
      }
    >
      <Fade id={kind}>
        {count === 0 ? (
          isFuel ? (
            <EmptyState icon={<IconFuel size={24} />} title="No fill-ups yet" message="Add one to see your mileage." action={{ label: 'Add fill-up', onPress: () => shell.open({ view: 'fuel' }) }} />
          ) : (
            <EmptyState icon={<IconWrench size={24} />} title="No services yet" message="Log services, repairs, tyres and insurance." action={{ label: 'Add service', onPress: () => shell.open({ view: 'service' }) }} />
          )
        ) : (
          <div className="stack">
            {!isFuel && present.length > 1 && (
              <div className="ui-chips" data-scroll role="group" aria-label="Category">
                {['all', ...present].map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="ui-chip"
                    aria-pressed={filter === c}
                    onClick={() => {
                      haptic('selection');
                      setCategory(c);
                      setLimit(PAGE);
                    }}
                  >
                    {categoryLabel(c)}
                  </button>
                ))}
              </div>
            )}
            <div className={panel ? 'columns' : undefined} data-split="end">
              {desktop ? (
                table
              ) : (
                <div className="stack">
                  {cards}
                  {count > limit && (
                    <Button variant="secondary" fullWidth onClick={() => setLimit(limit + PAGE)}>
                      Show older
                    </Button>
                  )}
                </div>
              )}
              {fuelPick && <Inspector {...details.fuel(fuelPick)} />}
              {servicePick && <Inspector {...details.service(servicePick)} />}
            </div>
          </div>
        )}
      </Fade>
    </Screen>
  );
}
