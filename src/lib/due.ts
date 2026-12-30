import type { ReminderStatus } from './calc';
import { fmtDayMonth, fmtKm, fmtShortDate } from './format';
import { showDistance } from './units';

const NEAR_DAYS = 30;
const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

/** How far off the distance is: "In 1,200 km", "1,200 km overdue". Null when distance isn't tracked. */
export function dueDistance(s: ReminderStatus): string | null {
  if (s.remainingKm === null) return null;
  if (Math.round(showDistance(Math.abs(s.remainingKm))) === 0) return 'Due now';
  return s.remainingKm < 0 ? `${fmtKm(-s.remainingKm)} overdue` : `In ${fmtKm(s.remainingKm)}`;
}

/** How far off the date is: "17 days overdue", "In 25 days, 21 Jan", "By 27 Jun 2027". Null when time isn't tracked. */
export function dueDate(s: ReminderStatus): string | null {
  if (s.remainingDays === null || !s.dueDate) return null;
  if (s.remainingDays < 0) return `${days(-s.remainingDays)} overdue`;
  if (s.remainingDays === 0) return 'Due today';
  if (s.remainingDays <= NEAR_DAYS) return `In ${days(s.remainingDays)}, ${fmtDayMonth(s.dueDate)}`;
  return `By ${fmtShortDate(s.dueDate)}`;
}

/** One line for a reminder: what is overdue, or whichever comes first of distance and date. */
export function dueText(s: ReminderStatus): string {
  const km = dueDistance(s);
  const date = dueDate(s);
  if (s.state === 'overdue') return (s.remainingDays !== null && s.remainingDays <= 0 ? date : km) ?? '';
  if (km && date) return `${km} or ${date.charAt(0).toLowerCase()}${date.slice(1)}`;
  return km ?? date ?? 'Add when it was last done';
}
