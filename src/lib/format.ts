import { distanceUnit, economyUnit, showDistance, showEconomy, showVolume, units, volumeUnit } from './units';

/** Created on first use: building Intl formatters is not free, and none are needed before the first render. */
const once = <T>(make: () => T) => {
  let value: T | undefined;
  return () => (value ??= make());
};
/** The same, but rebuilt when the currency changes. */
const inCurrency = (options: Intl.NumberFormatOptions) => {
  let made: { currency: string; format: Intl.NumberFormat } | undefined;
  return () => {
    const { currency } = units();
    if (made?.currency !== currency) made = { currency, format: new Intl.NumberFormat(undefined, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', ...options }) };
    return made.format;
  };
};
const money = inCurrency({ maximumFractionDigits: 0 });
const exact = inCurrency({});
const num = once(() => new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }));
const rate = inCurrency({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dec2 = once(() => new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const dec = once(() => new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }));

/** Totals, without small change. */
export const fmtMoney = (v: number) => money().format(v);
/** What one entry cost: with cents where people pay in them, whole rupees otherwise. */
export const fmtCost = (v: number) => (units().currency === 'INR' ? money() : exact()).format(v);
/** Distances, amounts of fuel and mileage arrive as stored (km, litres, km/L) and are shown in the chosen units. */
export const fmtOdo = (km: number) => num().format(showDistance(km));
export const fmtKm = (km: number) => `${fmtOdo(km)} ${distanceUnit()}`;
export const fmtFuel = (litres: number) => dec().format(showVolume(litres));
export const fmtVolume = (litres: number) => `${fmtFuel(litres)} ${volumeUnit()}`;
export const fmtNum = (v: number) => num().format(v);
/** Prices per litre and per km (or gallon and mile), to the paisa or cent. */
export const fmtRate = (v: number) => rate().format(v);
/** Always two decimals, so figures line up: 15.00 km/L. */
export const fmtMileage = (kmPerLitre: number) => `${fmtFixed(showEconomy(kmPerLitre))} ${economyUnit()}`;
export const fmtFixed = (v: number) => dec2().format(v);
/** The currency sign on its own, for the unit beside an amount field. */
export const currencySign = (currency = units().currency) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency;
export const fmtDec = (v: number) => dec().format(v);

// toLocaleDateString builds a new formatter on every call (slow in a long list); reuse these.
const dateWithYear = once(() => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }));
const dateNoYear = once(() => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }));

export function fmtDate(iso: string | null | undefined) {
  if (!iso) return '—';
  return dateWithYear().format(new Date(iso + 'T00:00:00'));
}

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Parses a form value to a number, or null when blank or unreadable. Accepts grouped figures such as 54,780 or 1,54,780. */
export function numOrNull(v: FormDataEntryValue | null): number | null {
  if (v === null || String(v).trim() === '') return null;
  const s = String(v).trim();
  const n = Number(/^\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s);
  return Number.isFinite(n) ? n : null;
}

export function strOrNull(v: FormDataEntryValue | null): string | null {
  const s = v === null ? '' : String(v).trim();
  return s === '' ? null : s;
}

const MS_DAY = 86_400_000;

/** Whole days from `iso` to today (negative = in the past). */
export function daysFromToday(iso: string, now: Date = new Date()): number {
  const [y, m, d] = iso.split('-').map(Number);
  const a = Date.UTC(y, m - 1, d);
  const b = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((a - b) / MS_DAY);
}

/** "12 Dec", or "12 Dec 2024" when it isn't this year. */
export function fmtShortDate(iso: string | null | undefined, now: Date = new Date()) {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return iso;
  return (d.getFullYear() === now.getFullYear() ? dateNoYear() : dateWithYear()).format(d);
}

/** "12 Dec": for dates close enough that the year is obvious. */
export const fmtDayMonth = (iso: string) => dateNoYear().format(new Date(iso + 'T00:00:00'));

const month = once(() => new Intl.DateTimeFormat(undefined, { month: 'long' }));
const monthYear = once(() => new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }));
const monthShort = once(() => new Intl.DateTimeFormat(undefined, { month: 'short' }));

/** "November", or "November 2025" when it isn't this year. Takes YYYY-MM. */
export function fmtMonth(ym: string, now: Date = new Date()) {
  const d = new Date(ym + '-01T00:00:00');
  return (d.getFullYear() === now.getFullYear() ? month() : monthYear()).format(d);
}
export const fmtMonthShort = (ym: string) => monthShort().format(new Date(ym + '-01T00:00:00'));

/** Humane dates (DESIGN.md S9): "Today", "Yesterday", "3 days ago", then absolute after 7 days. */
export function fmtRelDate(iso: string | null | undefined, now: Date = new Date()) {
  if (!iso) return '—';
  const diff = daysFromToday(iso, now);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  if (diff === 1) return 'Tomorrow';
  if (diff < 0 && diff >= -7) return `${-diff} days ago`;
  return fmtShortDate(iso, now);
}
