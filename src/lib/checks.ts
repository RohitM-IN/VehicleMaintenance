import { TABLES, type AllData, type TableName } from './types';

type AnyRow = Record<string, unknown>;
interface Rule {
  field: string;
  ok: (v: unknown) => boolean;
  /** Finishes the sentence "Couldn't save the entry. …". */
  message: string;
}

const number = (test: (n: number) => boolean) => (v: unknown) => v != null && v !== '' && Number.isFinite(Number(v)) && test(Number(v));
const optional = (ok: (v: unknown) => boolean) => (v: unknown) => v == null || ok(v);
const notNegative = number((n) => n >= 0);
const positive = number((n) => n > 0);
const filled = (v: unknown) => typeof v === 'string' && v.trim() !== '';
/** A real calendar day as YYYY-MM-DD (30 February is not one). */
const day = (v: unknown) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

/** What a sensible entry looks like. supabase/schema.sql enforces the same rules on the server: change both. */
const RULES: Record<TableName, Rule[]> = {
  vehicles: [
    { field: 'name', ok: filled, message: 'The name is missing.' },
    { field: 'start_odometer', ok: notNegative, message: "The starting reading can't be negative." },
  ],
  fuel_logs: [
    { field: 'date', ok: day, message: "The date isn't valid." },
    { field: 'odometer', ok: notNegative, message: "The odometer reading can't be negative." },
    { field: 'litres', ok: positive, message: 'The amount of fuel must be more than zero.' },
    { field: 'total_cost', ok: notNegative, message: "The cost can't be negative." },
    { field: 'remaining_litres', ok: optional(notNegative), message: "The fuel left in the tank can't be negative." },
  ],
  service_logs: [
    { field: 'date', ok: day, message: "The date isn't valid." },
    { field: 'title', ok: filled, message: 'The description is missing.' },
    { field: 'odometer', ok: optional(notNegative), message: "The odometer reading can't be negative." },
    { field: 'cost', ok: notNegative, message: "The cost can't be negative." },
  ],
  reminders: [
    { field: 'title', ok: filled, message: 'The name is missing.' },
    { field: 'interval_km', ok: optional(positive), message: 'The distance must be more than zero.' },
    { field: 'interval_months', ok: optional(positive), message: 'The number of months must be more than zero.' },
    { field: 'last_done_date', ok: optional(day), message: "The last done date isn't valid." },
    { field: 'last_done_odometer', ok: optional(notNegative), message: "The last done reading can't be negative." },
  ],
};

/** First thing wrong with a row, or null. Fields that aren't in it are not judged, so it also takes a partial change. */
export function rowProblem(table: TableName, row: object): string | null {
  const r = row as AnyRow;
  return RULES[table].find((rule) => r[rule.field] !== undefined && !rule.ok(r[rule.field]))?.message ?? null;
}

export type Problem = { [T in TableName]: { table: T; row: AllData[T][number]; message: string } }[TableName];

/** Entries saved or imported before these rules existed that break them. They are only pointed out, never changed. */
export function findProblems(data: AllData): Problem[] {
  return TABLES.flatMap((table) =>
    (data[table] as object[]).flatMap((row) => {
      const message = rowProblem(table, row);
      return message ? [{ table, row, message } as Problem] : [];
    })
  );
}
