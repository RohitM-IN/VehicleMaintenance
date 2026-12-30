import { useSyncExternalStore } from 'react';

/**
 * Units are a way of showing and typing figures. Everything is stored and worked out in kilometres and
 * litres, so changing them never touches the data, and a backup reads the same whatever is picked here.
 */
export type DistanceUnit = 'km' | 'mi';
export type VolumeUnit = 'l' | 'gal-us' | 'gal-uk';
export type EconomyUnit = 'km/l' | 'l/100km' | 'mpg-us' | 'mpg-uk';

export interface Units {
  distance: DistanceUnit;
  volume: VolumeUnit;
  economy: EconomyUnit;
  /** ISO 4217 code. Only the sign changes: amounts are never converted. */
  currency: string;
}

const KM: Record<DistanceUnit, number> = { km: 1, mi: 1.609344 };
const LITRES: Record<VolumeUnit, number> = { l: 1, 'gal-us': 3.785411784, 'gal-uk': 4.54609 };

export type PresetName = 'metric' | 'us' | 'uk';
/** British cars show miles and mpg, but fuel is sold by the litre. */
export const PRESETS: Record<PresetName, Omit<Units, 'currency'>> = {
  metric: { distance: 'km', volume: 'l', economy: 'km/l' },
  us: { distance: 'mi', volume: 'gal-us', economy: 'mpg-us' },
  uk: { distance: 'mi', volume: 'l', economy: 'mpg-uk' },
};
export const presetOf = (u: Units): PresetName | null =>
  (Object.keys(PRESETS) as PresetName[]).find((k) => (Object.keys(PRESETS[k]) as (keyof typeof PRESETS.us)[]).every((f) => PRESETS[k][f] === u[f])) ?? null;

const DEFAULT_CURRENCY = (import.meta.env.VITE_CURRENCY as string | undefined) || 'INR';
export const CURRENCIES = [...new Set([DEFAULT_CURRENCY, 'INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'SGD', 'AED', 'ZAR', 'BRL', 'MXN', 'JPY'])];
export const DEFAULT_UNITS: Units = { ...PRESETS.metric, currency: DEFAULT_CURRENCY };

/* ---------------------------------------------------------------- the choice, kept per device */

const KEY = 'vehicle-log:units';

/** Reads a saved choice, falling back field by field so a damaged value never breaks the app. */
export function parseUnits(json: string | null): Units {
  let saved: Partial<Units> | null = null;
  try {
    saved = JSON.parse(json ?? 'null') as Partial<Units> | null;
  } catch {
    /* defaults */
  }
  const s = saved ?? {};
  return {
    distance: s.distance && s.distance in KM ? s.distance : DEFAULT_UNITS.distance,
    volume: s.volume && s.volume in LITRES ? s.volume : DEFAULT_UNITS.volume,
    economy: s.economy && s.economy in ECONOMY_LABEL ? s.economy : DEFAULT_UNITS.economy,
    currency: typeof s.currency === 'string' && /^[A-Z]{3}$/.test(s.currency) ? s.currency : DEFAULT_UNITS.currency,
  };
}

export const ECONOMY_LABEL: Record<EconomyUnit, string> = { 'km/l': 'km/L', 'l/100km': 'L/100 km', 'mpg-us': 'mpg', 'mpg-uk': 'mpg' };

function load(): Units {
  try {
    return parseUnits(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_UNITS;
  }
}

let current = load();
const listeners = new Set<() => void>();

export const units = (): Units => current;

export function setUnits(change: Partial<Units>): void {
  current = { ...current, ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* still applies until the app is closed */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
/** The root component uses this, so a change repaints every figure on screen. */
export const useUnits = (): Units => useSyncExternalStore(subscribe, units, units);

/* ---------------------------------------------------------------- converting */

/** Drops binary noise so whole miles stay whole after a round trip through kilometres. */
const tidy = (v: number) => Math.round(v * 1e6) / 1e6;

export const showDistance = (km: number) => tidy(km / KM[current.distance]);
export const storeDistance = (v: number) => tidy(v * KM[current.distance]);
export const showVolume = (litres: number) => tidy(litres / LITRES[current.volume]);
export const storeVolume = (v: number) => tidy(v * LITRES[current.volume]);

/** From km/L. With L/100 km a lower figure is the better one. */
export function showEconomy(kmPerLitre: number): number {
  switch (current.economy) {
    case 'km/l':
      return kmPerLitre;
    case 'l/100km':
      return 100 / kmPerLitre;
    case 'mpg-us':
      return (kmPerLitre * LITRES['gal-us']) / KM.mi;
    case 'mpg-uk':
      return (kmPerLitre * LITRES['gal-uk']) / KM.mi;
  }
}

/** Prices are stored in full, so a price per litre or km becomes one per gallon or mile. */
export const perVolume = (cost: number, litres: number) => cost / showVolume(litres);
export const perDistance = (cost: number, km: number) => cost / showDistance(km);

/* ---------------------------------------------------------------- naming */

export const distanceUnit = () => current.distance;
export const distanceName = () => (current.distance === 'km' ? 'km' : 'mile');
export const volumeUnit = () => (current.volume === 'l' ? 'L' : 'gal');
export const volumeName = () => (current.volume === 'l' ? 'litre' : 'gallon');
export const economyUnit = () => ECONOMY_LABEL[current.economy];

/* ---------------------------------------------------------------- form fields */

/** What an edit field starts with: two decimals at most, no grouping. */
export const fieldValue = (stored: number | null | undefined, show: (v: number) => number): number | '' => (stored == null ? '' : Math.round(show(Number(stored)) * 100) / 100);

/**
 * What to store for a typed figure. A field that still shows what it started with keeps the stored value
 * exactly, so opening and saving an entry in other units never shifts it by a rounding error.
 */
export function readField(typed: number | null, stored: number | null | undefined, show: (v: number) => number, store: (v: number) => number): number | null {
  if (typed === null) return null;
  return stored != null && fieldValue(stored, show) === typed ? Number(stored) : store(typed);
}
export const readDistance = (typed: number | null, stored?: number | null) => readField(typed, stored, showDistance, storeDistance);
export const readVolume = (typed: number | null, stored?: number | null) => readField(typed, stored, showVolume, storeVolume);
