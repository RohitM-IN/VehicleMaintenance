import { describe, expect, it } from 'vitest';
import { reminderStatus } from './calc';
import { dueText } from './due';
import type { Reminder } from './types';

const base: Reminder = { id: 'r', vehicle_id: 'v', title: 'Oil' };
const text = (r: Partial<Reminder>, odo = 50000, today = '2026-12-27') => dueText(reminderStatus({ ...base, ...r }, odo, today));

describe('dueText', () => {
  it('leads with what is overdue', () => {
    expect(text({ interval_months: 6, last_done_date: '2026-06-10' })).toBe('17 days overdue');
    expect(text({ interval_km: 5000, last_done_odometer: 44000 })).toMatch(/^1,000 km overdue$/);
    // Distance is fine, the date has passed.
    expect(text({ interval_km: 5000, last_done_odometer: 49000, interval_months: 6, last_done_date: '2026-06-26' })).toBe('1 day overdue');
  });
  it('says today and now', () => {
    expect(text({ interval_months: 6, last_done_date: '2026-06-27' })).toBe('Due today');
    expect(text({ interval_km: 5000, last_done_odometer: 45000 })).toBe('Due now');
  });
  it('counts down when it is near, and names both limits', () => {
    expect(text({ interval_months: 12, last_done_date: '2026-01-21' })).toMatch(/^In 25 days, .*21/);
    expect(text({ interval_km: 5000, last_done_odometer: 50000, interval_months: 6, last_done_date: '2026-12-27' })).toMatch(/^In 5,000 km or by .*2027/);
  });
  it('asks for a start when nothing is recorded', () => {
    expect(text({ interval_km: 40000 })).toBe('Add when it was last done');
  });
});
