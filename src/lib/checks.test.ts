import { describe, expect, it } from 'vitest';
import { findProblems, rowProblem } from './checks';
import type { AllData } from './types';

const fuel = { id: 'f', vehicle_id: 'v', date: '2026-01-31', odometer: 100, litres: 5, total_cost: 500, full_tank: true, remaining_litres: null };

describe('rowProblem', () => {
  it('accepts normal rows, free fills and numbers that arrive as text', () => {
    expect(rowProblem('fuel_logs', fuel)).toBeNull();
    expect(rowProblem('fuel_logs', { ...fuel, total_cost: 0, litres: '5.2' })).toBeNull();
    expect(rowProblem('service_logs', { date: '2028-02-29', title: 'Oil', cost: 0, odometer: null })).toBeNull();
  });

  it('names what is wrong', () => {
    expect(rowProblem('fuel_logs', { ...fuel, litres: 0 })).toMatch(/amount of fuel must/);
    expect(rowProblem('fuel_logs', { ...fuel, remaining_litres: -1 })).toMatch(/left in the tank/);
    expect(rowProblem('fuel_logs', { ...fuel, date: '2026-02-30' })).toMatch(/date/);
    expect(rowProblem('fuel_logs', { ...fuel, odometer: null })).toMatch(/odometer/);
    expect(rowProblem('service_logs', { title: '  ' })).toMatch(/description/);
    expect(rowProblem('reminders', { interval_km: -5 })).toMatch(/distance/);
  });

  it('judges only the fields in a partial change', () => {
    expect(rowProblem('vehicles', { archived: true })).toBeNull();
    expect(rowProblem('reminders', { last_done_date: null, last_done_odometer: null })).toBeNull();
  });
});

it('findProblems lists only the entries that break a rule', () => {
  const data: AllData = {
    vehicles: [{ id: 'v', name: 'Car', start_odometer: 0, archived: false }],
    fuel_logs: [fuel, { ...fuel, id: 'bad', total_cost: -1 }],
    service_logs: [],
    reminders: [],
  };
  expect(findProblems(data).map((p) => [p.table, p.row.id])).toEqual([['fuel_logs', 'bad']]);
});
