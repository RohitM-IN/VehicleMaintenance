import { useState } from 'react';
import { IconFuel, IconPlus } from '../components/icons';
import { averageEfficiency, fuelEfficiency, type FuelRow } from '../lib/calc';
import { fmtCost, fmtDayMonth, fmtFixed, fmtMileage, fmtMoney, fmtOdo, fmtRate, fmtRelDate, fmtShortDate, fmtVolume } from '../lib/format';
import { distanceName, distanceUnit, perDistance, showDistance, showEconomy } from '../lib/units';
import { Button, EmptyState, ListGroup, Roll, Row, Screen, haptic, useIsWide, useScrub } from '../ui';
import { CategoryIcon, ReminderRow, categoryLabel, entryRowActions, odometerOf, reminderRows, useEntryActions, type VehicleScope } from './shared';
import { useShell } from './shell';

/** Home: the odometer and recent mileage first, then what is coming up, what it costs, and the latest entries. */
export default function Home({ scope }: { scope: VehicleScope }) {
  const shell = useShell();
  const act = useEntryActions();
  const wide = useIsWide();
  const { vehicle, fuel, service } = scope;

  const odo = odometerOf(scope);
  const rows = fuelEfficiency(fuel);
  const spent = fuel.reduce((s, f) => s + Number(f.total_cost), 0) + service.reduce((s, x) => s + Number(x.cost), 0);
  const driven = odo - (Number(vehicle.start_odometer) || 0);
  const avg = averageEfficiency(rows);
  const tanks = rows.filter((r) => r.efficiency !== null).slice(wide ? -10 : -7);
  // Bars and the comparison are in the units shown: with L/100 km a taller bar means more fuel.
  const figure = (t: FuelRow) => showEconomy(t.efficiency!);
  const best = Math.max(...tanks.map(figure)) * 1.04;
  const [picked, setPicked] = useState<string | null>(null);
  const tank = tanks.find((t) => t.id === picked) ?? tanks[tanks.length - 1];
  const diff = tank && avg ? figure(tank) - showEconomy(avg) : 0;

  const pick = (id: string) => {
    if (id !== tank?.id) haptic('selection');
    setPicked(id);
  };
  const scrub = useScrub((i) => pick(tanks[i].id));

  const upcoming = reminderRows(scope).slice(0, 2);
  const goReminders = () => shell.navigate({ tab: 'home', sub: 'reminders' });

  const recent = [
    ...rows.map((row) => ({ kind: 'fuel' as const, row, odo: Number(row.odometer) })),
    ...service.map((row) => ({ kind: 'service' as const, row, odo: Number(row.odometer ?? 0) })),
  ]
    .sort((a, b) => b.row.date.localeCompare(a.row.date) || b.odo - a.odo)
    .slice(0, wide ? 5 : 4);

  return (
    <Screen
      top={shell.topBar}
      banners={shell.banners}
      hero={
        <>
          <h1 className="ui-sr-only">{vehicle.name}</h1>
          <div className="hero-home">
            <div>
              <p className="hero-value" data-long={showDistance(odo) >= 99999.5 || undefined}>
                <Roll text={fmtOdo(odo)} />
                <span className="hero-unit">{distanceUnit()}</span>
              </p>
              {tank ? (
                <p className="hero-mileage" aria-live="polite">
                  <Roll text={fmtMileage(tank.efficiency!)} />
                  <span>{tanks.length > 1 && `${fmtFixed(Math.abs(diff))} ${diff >= 0 ? 'above' : 'below'} average`}</span>
                </p>
              ) : (
                <p className="hero-sub">{fuel.length ? 'Mileage shows after your next full tank' : driven > 0 ? 'Latest reading' : 'Your starting reading'}</p>
              )}
            </div>
            {tanks.length > 0 && (
              <div {...scrub} className="capsules" role="group" aria-label="Mileage per tank">
                {tanks.map((t, i) => (
                  <button
                    key={t.id}
                    type="button"
                    className="ui-plain capsule"
                    aria-pressed={t === tank}
                    aria-label={`${fmtShortDate(t.date)}, ${fmtMileage(t.efficiency!)}`}
                    style={{ ['--at' as string]: i }}
                    onClick={() => pick(t.id)}
                  >
                    <i style={{ height: Math.round((figure(t) / best) * (wide ? 132 : 122)) }} />
                    <span>{fmtDayMonth(t.date)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      }
    >
      {fuel.length === 0 && (
        <EmptyState icon={<IconFuel size={24} />} title="No fill-ups yet" message="Add one to see your mileage." action={{ label: 'Add fill-up', onPress: () => shell.open({ view: 'fuel' }) }} />
      )}
      {(recent.length > 0 || scope.reminders.length > 0) && (
        <div className="columns">
          <div className="stack">
            <ListGroup
              live
              title="Coming up"
              aside={
                <Button variant="tertiary" onClick={goReminders}>
                  See all
                </Button>
              }
            >
              {upcoming.length ? (
                upcoming.map((x) => <ReminderRow key={x.r.id} {...x} />)
              ) : (
                <Row key="add" icon={<IconPlus size={20} />} title="Add a reminder" subtitle="Oil changes, insurance or tyres" onPress={() => shell.open({ view: 'reminder' })} />
              )}
            </ListGroup>
            <dl className="tiles">
              <div className="tile">
                <dt>Cost per {distanceName()}</dt>
                <dd>{driven > 0 && spent > 0 ? <Roll text={fmtRate(perDistance(spent, driven))} /> : '–'}</dd>
              </div>
              <div className="tile">
                <dt>Total spent</dt>
                <dd>
                  <Roll text={fmtMoney(spent)} />
                </dd>
              </div>
            </dl>
          </div>
          {recent.length > 0 && (
            <ListGroup
              live
              title="Recent"
              aside={
                <Button variant="tertiary" onClick={() => shell.navigate({ tab: 'log' })}>
                  Open log
                </Button>
              }
            >
              {recent.map((x) =>
                x.kind === 'fuel' ? (
                  <Row
                    key={x.row.id}
                    icon={<IconFuel size={20} />}
                    title="Fuel"
                    subtitle={`${fmtRelDate(x.row.date)} · ${fmtVolume(Number(x.row.litres))}`}
                    value={fmtCost(Number(x.row.total_cost))}
                    onPress={() => shell.show('fuel', x.row.id)}
                    {...entryRowActions(() => shell.open({ view: 'fuel', row: x.row }), () => act.deleteFuel(x.row))}
                  />
                ) : (
                  <Row
                    key={x.row.id}
                    icon={<CategoryIcon category={x.row.category} />}
                    title={x.row.title}
                    subtitle={`${fmtRelDate(x.row.date)} · ${categoryLabel(x.row.category)}`}
                    value={fmtCost(Number(x.row.cost))}
                    onPress={() => shell.show('service', x.row.id)}
                    {...entryRowActions(() => shell.open({ view: 'service', row: x.row }), () => act.deleteService(x.row))}
                  />
                )
              )}
            </ListGroup>
          )}
        </div>
      )}
    </Screen>
  );

}
