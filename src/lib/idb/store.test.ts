import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { Store } from './store';

let n = 0;
const fresh = () => Store.open(`test-${++n}`);

describe('IndexedDB Store', () => {
  it('round-trips rows, applies defaults and keeps booleans', async () => {
    const s = await fresh();
    const v = await s.insert('vehicles', { name: 'Car', start_odometer: 100, archived: false });
    expect(v.archived).toBe(false);
    expect(v.fuel_type).toBe('petrol');
    expect(typeof v.id).toBe('string');
    expect(v.created_at).toBeTruthy();
    await s.insert('fuel_logs', { vehicle_id: v.id, date: '2026-01-01', odometer: 200, litres: 10, total_cost: 5, full_tank: false });
    const all = await s.listAll();
    expect(all.fuel_logs[0].full_tank).toBe(false);
    expect(all.vehicles).toHaveLength(1);
  });

  it('updates and cascades deletes', async () => {
    const s = await fresh();
    const v = await s.insert('vehicles', { name: 'Car', start_odometer: 0, archived: false });
    await s.insert('reminders', { vehicle_id: v.id, title: 'Oil' });
    await s.insert('service_logs', { vehicle_id: v.id, date: '2026-01-01', title: 'Svc' });
    await s.update('vehicles', v.id as string, { name: 'Truck', archived: true });
    expect((await s.listAll()).vehicles[0]).toMatchObject({ name: 'Truck', archived: true });
    await s.remove('vehicles', v.id as string);
    const all = await s.listAll();
    expect(all.reminders).toHaveLength(0);
    expect(all.service_logs).toHaveLength(0);
  });

  it('restore upserts by id and ignores unknown columns', async () => {
    const s = await fresh();
    const v = await s.insert('vehicles', { name: 'Car', start_odometer: 0, archived: false });
    await s.restore({ vehicles: [{ id: v.id, name: 'Renamed', start_odometer: 5, archived: false, user_id: 'x' } as never] });
    const all = await s.listAll();
    expect(all.vehicles).toHaveLength(1);
    expect(all.vehicles[0].name).toBe('Renamed');
    expect(all.vehicles[0]).not.toHaveProperty('user_id');
  });

  it('two connections (tabs) see each other\'s writes', async () => {
    const a = await Store.open('shared');
    const b = await Store.open('shared');
    await a.insert('vehicles', { name: 'A', start_odometer: 0, archived: false });
    await b.insert('vehicles', { name: 'B', start_odometer: 0, archived: false });
    expect((await a.listAll()).vehicles).toHaveLength(2);
  });
});
