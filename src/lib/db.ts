import type { SupabaseClient } from '@supabase/supabase-js';
import { rowProblem } from './checks';
import { loadConfig } from './config';
import { Store } from './idb/store';
import { planMerge, type ConflictStrategy, type MergeReport } from './merge';
import { TABLES, type AllData, type TableName, type Tables } from './types';

type Row<T extends TableName> = Tables[T];
type NewRow<T extends TableName> = Omit<Row<T>, 'id'> & { id?: string };

const config = loadConfig();
const useSupabase = config.backend === 'supabase' && !!config.supabaseUrl && !!config.supabaseKey;

/**
 * Null when the app is using on-device IndexedDB. In Supabase mode it is set by `initDb()`: the
 * client library (~100 KB) is only downloaded when it is actually the chosen storage.
 */
export let supabase: SupabaseClient | null = null;
/** True when data lives in the on-device IndexedDB database (no account, no server). Known synchronously. */
export const isLocalMode = !useSupabase;

let local: Store | null = null;
function store(): Store {
  if (!local) throw new Error('Storage is not ready yet.');
  return local;
}

function client(): SupabaseClient {
  if (!supabase) throw new Error('Storage is not ready yet.');
  return supabase;
}

/** Set after initDb() in on-device mode. `persistent: false` means the browser may evict the data. */
export const storageStatus: { persistent: boolean; reason?: string } = { persistent: true };

/** Runs `fn` when another tab changed the on-device data. Returns an unsubscribe function. */
export function onExternalChange(fn: () => void): () => void {
  return local ? local.onExternalChange(fn) : () => {};
}

const LEGACY_PREFIX = 'vehicle-log:';

/** One-time import of data the old localStorage demo mode kept in this browser. */
async function migrateLegacyDemoData(): Promise<void> {
  try {
    if (localStorage.getItem(LEGACY_PREFIX + 'migrated')) return;
    const legacy = {} as Record<TableName, unknown[]>;
    for (const t of TABLES) legacy[t] = JSON.parse(localStorage.getItem(LEGACY_PREFIX + t) ?? '[]');
    const wanted = legacy.vehicles.length > 0 && !(await store().listAll()).vehicles.length;
    if (wanted) await store().restore(legacy as unknown as AllData);
    // Only once the import has worked, so a failed one is tried again next time.
    localStorage.setItem(LEGACY_PREFIX + 'migrated', '1');
    // Imported, so the old copy is no longer needed. One that was not imported is left alone.
    if (wanted) for (const t of TABLES) localStorage.removeItem(LEGACY_PREFIX + t);
  } catch {
    /* legacy data stays in localStorage untouched; nothing to do */
  }
}

let initPromise: Promise<void> | null = null;

/**
 * Must resolve before the first data call. Idempotent, so `main.tsx` can start it before React
 * renders (the database then opens in parallel with the UI bundle).
 */
export function initDb(): Promise<void> {
  initPromise ??= (async () => {
    if (useSupabase) {
      const { createClient } = await import('@supabase/supabase-js');
      supabase = createClient(config.supabaseUrl, config.supabaseKey);
      return;
    }
    try {
      local = await Store.open();
    } catch (e) {
      throw new Error(`This browser can't open on-device storage: ${(e as Error).message}`);
    }
    // Ask the browser not to evict our data under storage pressure.
    navigator.storage?.persist?.().catch(() => {});
    await migrateLegacyDemoData();
  })();
  return initPromise;
}

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** Same rules for both storages. Imports and Undo don't pass here: an odd old entry must never block those. */
function verify(table: TableName, row: object): void {
  const problem = rowProblem(table, row);
  if (problem) throw new Error(problem);
}

export async function listAll(): Promise<AllData> {
  if (isLocalMode) return store().listAll();
  const results = await Promise.all(TABLES.map((t) => client().from(t).select('*').order('created_at')));
  results.forEach((r) => fail(r.error));
  const [vehicles, fuel_logs, service_logs, reminders] = results.map((r) => r.data ?? []);
  return { vehicles, fuel_logs, service_logs, reminders } as AllData;
}

export async function insertRow<T extends TableName>(table: T, row: NewRow<T>): Promise<Row<T>> {
  verify(table, row);
  if (isLocalMode) return (await store().insert(table, row)) as unknown as Row<T>;
  const { data, error } = await client().from(table).insert(row).select().single();
  fail(error);
  return data as Row<T>;
}

export async function updateRow<T extends TableName>(
  table: T,
  id: string,
  patch: Partial<Row<T>>
): Promise<void> {
  verify(table, patch);
  if (isLocalMode) return store().update(table, id, patch);
  const { error } = await client().from(table).update(patch).eq('id', id);
  fail(error);
}

export async function deleteRow(table: TableName, id: string): Promise<void> {
  if (isLocalMode) return store().remove(table, id);
  const { error } = await client().from(table).delete().eq('id', id);
  fail(error);
}

/** Upserts every row of a backup by id; existing rows are overwritten, nothing is deleted. */
export async function restoreAll(data: AllData): Promise<void> {
  // Drop the owner so rows are assigned to whoever is signed in now.
  const rows = {} as AllData;
  for (const t of TABLES) {
    (rows as Record<TableName, unknown[]>)[t] = (data[t] ?? []).map((r) => {
      const { user_id: _owner, ...rest } = r as typeof r & { user_id?: string };
      return rest;
    });
  }
  if (isLocalMode) return store().restore(rows);
  for (const table of TABLES) {
    if (!rows[table].length) continue;
    const { error } = await client().from(table).upsert(rows[table]);
    fail(error);
  }
}

const PENDING_KEY = 'vehicle-log:pending-copy';

interface PendingCopy {
  strategy: ConflictStrategy;
  data: AllData;
}

/**
 * Reads everything from the active backend and parks it in this browser so the backend we are about to
 * switch to can import it on next load (Supabase needs a signed-in user first, so it can't be written now).
 * Throws if the active backend can't be read; nothing is parked in that case.
 */
export async function stashDataForSwitch(strategy: ConflictStrategy): Promise<number> {
  const data = await listAll();
  const pending: PendingCopy = { strategy, data };
  localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  return TABLES.reduce((n, t) => n + data[t].length, 0);
}

export function discardPendingCopy(): void {
  localStorage.removeItem(PENDING_KEY);
}

/** Copies rows into the active backend without clobbering by accident; see planMerge. */
export async function mergeAll(data: AllData, strategy: ConflictStrategy): Promise<MergeReport> {
  const { toWrite, report } = planMerge(await listAll(), data, strategy);
  await restoreAll(toWrite);
  return report;
}

/**
 * Imports data parked by stashDataForSwitch into the (now active) backend. Rows are upserted by id, so a
 * retry is harmless. Returns a message to show, or null when nothing was pending. The parked copy is kept
 * on failure so the next load can retry.
 */
export async function applyPendingCopy(): Promise<string | null> {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(PENDING_KEY);
  } catch {
    return null;
  }
  // Into a temporary copy the import would be lost, and the parked data with it: keep it for next time.
  if (!raw || (isLocalMode && !storageStatus.persistent)) return null;
  try {
    const { data, strategy } = JSON.parse(raw) as PendingCopy;
    const r = await mergeAll(data, strategy);
    localStorage.removeItem(PENDING_KEY);
    const parts = [`${r.added} added`, `${r.unchanged} already present`];
    if (r.conflicts) {
      parts.push(
        strategy === 'overwrite'
          ? `${r.overwritten} existing entries replaced by the copied version`
          : `${r.conflicts} entries differ from what was already here, so the existing version was kept`
      );
    }
    return `Copied your previous data here: ${parts.join(', ')}.`;
  } catch (ex) {
    return `Couldn't copy your previous data yet (${(ex as Error).message}). It will retry on next load.`;
  }
}
