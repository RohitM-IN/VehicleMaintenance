import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { averageEfficiency, costsByCategory, fuelEfficiency, monthlyCosts, type FuelRow } from '../lib/calc';
import { fmtMileage, fmtMoney, fmtMonth, fmtMonthShort, fmtShortDate, today } from '../lib/format';
import { Button, EmptyState, ListGroup, Roll, Row, Screen, Segmented, haptic, useIsWide, useScrub } from '../ui';
import { IconChart } from '../components/icons';
import { CategoryIcon, categoryLabel, type VehicleScope } from './shared';
import { showEconomy } from '../lib/units';
import { useShell } from './shell';

type Range = '6' | '12' | '24';
/** Bar width in px on a phone, by months shown. */
const BAR: Record<Range, number> = { '6': 38, '12': 20, '24': 9 };
const SHORT_LIST = 4;

/** Spending by month and by category, and how mileage moves. Tapping a month narrows the totals to it. */
export default function Reports({ scope }: { scope: VehicleScope }) {
  const shell = useShell();
  const wide = useIsWide();
  const { fuel, service } = scope;
  const [range, setRange] = useState<Range>('12');
  const [month, setMonth] = useState<string | null>(null);
  const [allMonths, setAllMonths] = useState(false);
  const n = Number(range);
  const scrub = useScrub((i) => {
    haptic('selection');
    setMonth(months[i].month);
  });
  const months = monthlyCosts({ fuel_logs: fuel, service_logs: service }, today().slice(0, 7), n);

  if (!fuel.length && !service.length)
    return (
      <Screen top={shell.topBar} banners={shell.banners} hero={<h1 className="hero-title">Reports</h1>}>
        <EmptyState icon={<IconChart size={24} />} title="Nothing to report yet" message="Your spending and mileage show here." action={{ label: 'Add fill-up', onPress: () => shell.open({ view: 'fuel' }) }} />
      </Screen>
    );

  const [first, last] = [months[0].month, months[n - 1].month];
  const within = <T extends { date: string }>(rows: T[]) =>
    rows.filter((r) => {
      const m = r.date.slice(0, 7);
      return month ? m === month : m >= first && m <= last;
    });
  const categories = costsByCategory(within(fuel), within(service)).filter((c) => c.total > 0);
  const fuelTotal = within(fuel).reduce((s, f) => s + Number(f.total_cost), 0);
  const total = categories.reduce((s, c) => s + c.total, 0);
  const max = Math.max(1, ...months.map((m) => m.fuel + m.other));
  const plot = wide ? 168 : 126;
  const spentMonths = [...months].reverse().filter((m) => m.fuel + m.other > 0);
  const tanks = fuelEfficiency(fuel).filter((r) => r.efficiency !== null && r.date.slice(0, 7) >= first && r.date.slice(0, 7) <= last);

  return (
    <Screen
      top={shell.topBar}
      banners={shell.banners}
      hero={
        <>
          <div className="hero-row" data-wide>
            <div className="spend" aria-live="polite">
              <h1>
                {month ? fmtMonth(month) : 'Total spent'}
                <b>
                  <Roll text={fmtMoney(total)} />
                </b>
              </h1>
              <span>{month ? '' : `${fmtMoney(total / n)} a month`}</span>
            </div>
            <Segmented
              tone="hero"
              label="Period"
              value={range}
              onChange={(r) => {
                setRange(r);
                setMonth(null);
                setAllMonths(false);
              }}
              options={[
                { value: '6', label: '6 months' },
                { value: '12', label: '12 months' },
                { value: '24', label: '24 months' },
              ]}
            />
          </div>
          <div {...scrub} className="months" role="group" aria-label="Spending per month" data-picked={month ? '' : undefined} style={{ ['--bar' as string]: `${BAR[range] * (wide ? 1.5 : 1)}px` }}>
            {months.map((m, i) => (
              <button
                key={m.month}
                type="button"
                className="ui-plain month"
                aria-pressed={month === m.month}
                style={{ ['--at' as string]: Math.round((i * 12) / n) }}
                aria-label={`${fmtMonth(m.month)}, ${fmtMoney(m.fuel + m.other)}`}
                onClick={() => {
                  haptic('selection');
                  setMonth(month === m.month ? null : m.month);
                }}
              >
                <i className="series-service" style={{ height: Math.round((m.other / max) * plot) }} />
                <i className="series-fuel" style={{ height: Math.round((m.fuel / max) * plot) }} />
                <span>{n < 24 || i % 3 === 0 ? fmtMonthShort(m.month) : ''}</span>
              </button>
            ))}
          </div>
          <div className="legend">
            <span>
              <i className="series-fuel" />
              Fuel <b>{fmtMoney(fuelTotal)}</b>
            </span>
            <span>
              <i className="series-service" />
              Service <b>{fmtMoney(total - fuelTotal)}</b>
            </span>
          </div>
        </>
      }
    >
      <div className="columns">
        {categories.length ? (
          <ListGroup title="Where it went">
            {categories.map((c) => {
              const share = (c.total / total) * 100;
              return (
                <Row
                  key={c.category}
                  icon={<CategoryIcon category={c.category} />}
                  title={categoryLabel(c.category)}
                  subtitle={
                    <span className="share" aria-hidden="true">
                      <i style={{ width: `${share}%` }} />
                    </span>
                  }
                  value={fmtMoney(c.total)}
                  note={`${Math.round(share)}%`}
                />
              );
            })}
          </ListGroup>
        ) : (
          <ListGroup title="Where it went">
            <Row title="Nothing spent" subtitle={month ? fmtMonth(month) : `In the last ${n} months`} />
          </ListGroup>
        )}
        <div className="stack">
          <section className="ui-group">
            <div className="ui-group-header">
              <h2>Mileage</h2>
            </div>
            {tanks.length > 1 ? (
              <Trend key={range} tanks={tanks} />
            ) : (
              <div className="trend">
                <p className="ui-note">Shows after two full tanks in this period.</p>
              </div>
            )}
          </section>
          {spentMonths.length > 0 && (
            <div className="stack" data-tight>
              <ListGroup title="Month by month">
                {spentMonths.slice(0, allMonths ? undefined : SHORT_LIST).map((m) => (
                  <Row
                    key={m.month}
                    title={fmtMonth(m.month)}
                    subtitle={[m.fuel > 0 && `Fuel ${fmtMoney(m.fuel)}`, m.other > 0 && `Service ${fmtMoney(m.other)}`].filter(Boolean).join(' · ')}
                    value={fmtMoney(m.fuel + m.other)}
                  />
                ))}
              </ListGroup>
              {!allMonths && spentMonths.length > SHORT_LIST && (
                <Button variant="secondary" fullWidth onClick={() => setAllMonths(true)}>
                  Show all months
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </Screen>
  );
}

/** Mileage per full tank with a dashed average. Drag, hover or use the arrow keys to read a point, with a tick per point. */
function Trend({ tanks }: { tanks: FuelRow[] }) {
  const [at, setAt] = useState<number | null>(null);
  const last = useRef<number | null>(null);
  const average = averageEfficiency(tanks)!;
  // Drawn in the units shown, so the line always moves the way its figures do.
  const values = tanks.map((t) => showEconomy(t.efficiency!));
  const avg = showEconomy(average);
  const room = Math.max(0.1, (Math.max(...values) - Math.min(...values)) * 0.12);
  const lo = Math.min(...values) - room;
  const hi = Math.max(...values) + room;
  const end = tanks.length - 1;
  const x = (i: number) => (i / end) * 100;
  const y = (v: number) => 100 - ((v - lo) / (hi - lo)) * 100;

  const pick = (i: number | null) => {
    const next = i === null ? null : Math.max(0, Math.min(end, i));
    if (next === last.current) return;
    last.current = next;
    if (next !== null) haptic('selection');
    setAt(next);
  };
  const follow = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    pick(Math.round(((e.clientX - box.left) / box.width) * end));
  };
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (e.key === 'Escape') pick(null);
    else if (step) {
      e.preventDefault();
      pick((at ?? (step > 0 ? -1 : end + 1)) + step);
    }
  };
  const label = at === null ? 'Average' : fmtShortDate(tanks[at].date);
  const value = fmtMileage(at === null ? average : tanks[at].efficiency!);

  return (
    <div className="trend">
      <p className="trend-head">
        <b>{value}</b>
        <span>{label}</span>
      </p>
      <div
        className="trend-plot"
        role="slider"
        tabIndex={0}
        aria-label="Mileage per full tank"
        aria-valuemin={1}
        aria-valuemax={tanks.length}
        aria-valuenow={(at ?? end) + 1}
        aria-valuetext={`${label}, ${value}`}
        onPointerDown={follow}
        onPointerMove={follow}
        onPointerLeave={(e) => e.pointerType === 'mouse' && pick(null)}
        onKeyDown={onKey}
      >
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          <line x1="0" x2="1000" y1={y(avg)} y2={y(avg)} />
          <path d={values.map((v, i) => `${i ? 'L' : 'M'}${(x(i) * 10).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')} />
        </svg>
        {at !== null && <span className="trend-dot" style={{ left: `${x(at)}%`, top: `${y(values[at])}%` }} />}
      </div>
      <p className="trend-axis">
        <span>{fmtShortDate(tanks[0].date)}</span>
        <span>Dashed line is the average</span>
        <span>{fmtShortDate(tanks[end].date)}</span>
      </p>
    </div>
  );
}
