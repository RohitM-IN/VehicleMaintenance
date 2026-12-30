import { TABLES, type AllData, type TableName } from '../types';

type Row = Record<string, unknown>;

export const DB_NAME = 'vehicle-log';
const CHANNEL = 'vehicle-log:changes';

/** Columns each table accepts (anything else in a row, such as a Supabase `user_id`, is dropped). */
const COLUMNS: Record<TableName, string[]> = {
  vehicles: ['name', 'make', 'model', 'year', 'plate', 'fuel_type', 'start_odometer', 'archived', 'created_at'],
  fuel_logs: ['vehicle_id', 'date', 'odometer', 'litres', 'total_cost', 'full_tank', 'remaining_litres', 'station', 'notes', 'created_at'],
  service_logs: ['vehicle_id', 'date', 'odometer', 'category', 'title', 'cost', 'vendor', 'notes', 'created_at'],
  reminders: ['vehicle_id', 'title', 'interval_km', 'interval_months', 'last_done_date', 'last_done_odometer', 'notes', 'created_at'],
};

/** Values a new row gets when the caller leaves a column out (mirrors the old SQL defaults). */
const DEFAULTS: Record<TableName, Row> = {
  vehicles: { fuel_type: 'petrol', start_odometer: 0, archived: false },
  fuel_logs: { total_cost: 0, full_tank: true },
  service_logs: { category: 'service', cost: 0 },
  reminders: {},
};

const CHILD_TABLES: TableName[] = ['fuel_logs', 'service_logs', 'reminders'];

/**
 * Steps that bring the database up to date, oldest first. IndexedDB remembers how many it has had (its version),
 * so each runs once, and all of them in one transaction: if one fails, the data stays exactly as it was.
 * Never change or reorder a step that has shipped: add one at the end.
 */
const MIGRATIONS: ((db: IDBDatabase, tx: IDBTransaction) => void)[] = [
  // v1: one store per table.
  (db) => {
    for (const t of TABLES) {
      const os = db.createObjectStore(t, { keyPath: 'id' });
      if (t !== 'vehicles') os.createIndex('vehicle_id', 'vehicle_id');
    }
  },
  // v2: fuel entries saved before `remaining_litres` existed get it as empty. Nothing else is touched.
  (_db, tx) => {
    const req = tx.objectStore('fuel_logs').openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      if (cursor.value.remaining_litres === undefined) cursor.update({ ...cursor.value, remaining_litres: null });
      cursor.continue();
    };
  },
];

const done = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const finished = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted.'));
  });

function pick(table: TableName, row: Row): Row {
  const out: Row = {};
  for (const c of COLUMNS[table]) if (row[c] !== undefined) out[c] = row[c];
  return out;
}

/**
 * Data access over IndexedDB. Any number of tabs can use it at once:
 * every write is one transaction, and other tabs are told about it through a BroadcastChannel.
 */
export class Store {
  private channel: BroadcastChannel | null = null;

  private constructor(private db: IDBDatabase) {
    // Another tab upgrading the schema must not be blocked by this connection.
    db.onversionchange = () => db.close();
    try {
      this.channel = new BroadcastChannel(CHANNEL);
    } catch {
      /* no BroadcastChannel: other tabs refresh on focus instead */
    }
  }

  static async open(name = DB_NAME): Promise<Store> {
    const req = indexedDB.open(name, MIGRATIONS.length);
    req.onupgradeneeded = (e) => {
      for (const step of MIGRATIONS.slice(e.oldVersion)) step(req.result, req.transaction!);
    };
    return new Store(await done(req));
  }

  /** Calls `fn` when a write happened in another tab. Returns an unsubscribe function. */
  onExternalChange(fn: () => void): () => void {
    if (!this.channel) return () => {};
    const ch = this.channel;
    ch.addEventListener('message', fn);
    return () => ch.removeEventListener('message', fn);
  }

  private notify(): void {
    this.channel?.postMessage('changed');
  }

  async listAll(): Promise<AllData> {
    const tx = this.db.transaction(TABLES, 'readonly');
    const lists = await Promise.all(TABLES.map((t) => done(tx.objectStore(t).getAll() as IDBRequest<Row[]>)));
    const out = {} as Record<TableName, Row[]>;
    TABLES.forEach((t, i) => (out[t] = lists[i].sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')))));
    return out as unknown as AllData;
  }

  async insert(table: TableName, row: Row): Promise<Row> {
    const full: Row = {
      ...DEFAULTS[table],
      ...pick(table, row),
      id: (row.id as string | undefined) ?? crypto.randomUUID(),
    };
    full.created_at ??= new Date().toISOString();
    const tx = this.db.transaction(table, 'readwrite');
    tx.objectStore(table).add(full);
    await finished(tx);
    this.notify();
    return full;
  }

  async update(table: TableName, id: string, patch: Row): Promise<void> {
    const clean = pick(table, patch);
    if (!Object.keys(clean).length) return;
    const tx = this.db.transaction(table, 'readwrite');
    const os = tx.objectStore(table);
    const existing = (await done(os.get(id))) as Row | undefined;
    if (existing) os.put({ ...existing, ...clean });
    await finished(tx);
    this.notify();
  }

  /** Deleting a vehicle also deletes its logs and reminders, in the same transaction. */
  async remove(table: TableName, id: string): Promise<void> {
    const tx = this.db.transaction(TABLES, 'readwrite');
    tx.objectStore(table).delete(id);
    if (table === 'vehicles') {
      for (const child of CHILD_TABLES) {
        const os = tx.objectStore(child);
        const keys = await done(os.index('vehicle_id').getAllKeys(id));
        for (const k of keys) os.delete(k);
      }
    }
    await finished(tx);
    this.notify();
  }

  /** Upserts every row by id in one transaction; nothing is deleted. */
  async restore(data: Partial<AllData>): Promise<void> {
    const tx = this.db.transaction(TABLES, 'readwrite');
    for (const t of TABLES) {
      const os = tx.objectStore(t);
      for (const row of (data[t] ?? []) as unknown as Row[]) {
        os.put({ ...DEFAULTS[t], ...pick(t, row), id: row.id, created_at: row.created_at ?? new Date().toISOString() });
      }
    }
    await finished(tx);
    this.notify();
  }

  close(): void {
    this.channel?.close();
    this.db.close();
  }
}
