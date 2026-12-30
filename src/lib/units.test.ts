import { afterEach, describe, expect, it } from 'vitest';
import { reminderStatus } from './calc';
import { dueText } from './due';
import { fmtCost, fmtKm, fmtMileage, fmtMoney, fmtVolume } from './format';
import { DEFAULT_UNITS, PRESETS, fieldValue, parseUnits, perVolume, presetOf, readDistance, readVolume, setUnits, showDistance, showEconomy, showVolume, storeDistance, units } from './units';

afterEach(() => setUnits(DEFAULT_UNITS));

describe('units', () => {
  it('leaves metric figures exactly as they are', () => {
    expect(storeDistance(54780.5)).toBe(54780.5);
    expect(readVolume(31.27)).toBe(31.27);
    expect(showEconomy(15)).toBe(15);
  });
  it('converts known figures', () => {
    setUnits(PRESETS.us);
    expect(storeDistance(100)).toBeCloseTo(160.9344, 6);
    expect(showVolume(3.785411784)).toBeCloseTo(1, 6);
    expect(showEconomy(10)).toBeCloseTo(23.52, 2);
    setUnits(PRESETS.uk);
    expect(showEconomy(10)).toBeCloseTo(28.25, 2);
    expect(showVolume(40)).toBe(40);
    setUnits({ economy: 'l/100km' });
    expect(showEconomy(20)).toBe(5);
  });
  it('mpg agrees with miles divided by gallons', () => {
    setUnits(PRESETS.us);
    const [km, litres] = [storeDistance(300), readVolume(10)!];
    expect(showEconomy(km / litres)).toBeCloseTo(30, 4);
  });
  it('returns every whole reading it was given', () => {
    setUnits(PRESETS.us);
    for (let mi = 0; mi < 300000; mi += 977) expect(showDistance(storeDistance(mi))).toBe(mi);
  });
  it('keeps the stored value when a field is saved untouched', () => {
    setUnits(PRESETS.us);
    const shown = fieldValue(54780, showDistance);
    expect(shown).toBe(34038.71);
    expect(readDistance(shown as number, 54780)).toBe(54780);
    expect(readDistance(34039, 54780)).toBeCloseTo(54780.46, 2);
    expect(readDistance(null, 54780)).toBeNull();
  });
  it('gives a price per gallon', () => {
    setUnits(PRESETS.us);
    expect(perVolume(35, readVolume(10)!)).toBeCloseTo(3.5, 5);
  });
  it('recognises the presets, whatever the currency', () => {
    expect(presetOf({ ...PRESETS.us, currency: 'INR' })).toBe('us');
    expect(presetOf({ ...PRESETS.us, volume: 'l', currency: 'USD' })).toBeNull();
  });
  it('falls back field by field on a damaged choice', () => {
    expect(parseUnits('{oops')).toEqual(DEFAULT_UNITS);
    expect(parseUnits('{"distance":"mi","volume":"cups","currency":"dollars"}')).toEqual({ ...DEFAULT_UNITS, distance: 'mi' });
  });
});

describe('formatting follows the units', () => {
  it('names them', () => {
    setUnits({ ...PRESETS.us, currency: 'USD' });
    expect(units().currency).toBe('USD');
    expect(fmtKm(storeDistance(1200))).toMatch(/^1,200 mi$/);
    expect(fmtVolume(3.785411784)).toBe('1 gal');
    expect(fmtMileage(10)).toBe('23.52 mpg');
    expect(fmtCost(45.67)).toMatch(/\$45\.67/);
    expect(fmtMoney(1234.4)).toMatch(/\$1,234$/);
    setUnits({ currency: 'EUR' });
    expect(fmtMoney(10)).toMatch(/€/);
  });
  it('a reminder kept in miles is due exactly on its mile', () => {
    setUnits(PRESETS.us);
    const at = (odo: number) => {
      const r = { id: 'r', vehicle_id: 'v', title: 'Oil', interval_km: storeDistance(5000), last_done_odometer: storeDistance(45001) };
      const s = reminderStatus(r, storeDistance(odo), '2026-12-27');
      return [s.state, dueText(s)];
    };
    expect(at(50001)).toEqual(['overdue', 'Due now']);
    expect(at(50101)).toEqual(['overdue', '100 mi overdue']);
    expect(at(45001)).toEqual(['ok', 'In 5,000 mi']);
  });
});
