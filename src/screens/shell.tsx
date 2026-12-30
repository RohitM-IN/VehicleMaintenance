import { createContext, useContext, type ReactNode } from 'react';
import type { FuelLog, Reminder, ServiceLog, Vehicle } from '../lib/types';
import type { VehicleScope } from './shared';

export type Tab = 'home' | 'log' | 'reports' | 'more';
/** Pushed screens. `reminders` can be opened from any tab (header bell); the rest live under More. */
export type Sub = 'reminders' | 'vehicles' | 'units' | 'backup' | 'storage' | 'account';
export interface Route {
  tab: Tab;
  /** A pushed screen on top of the tab. */
  sub?: Sub;
}

export type EntryKind = 'fuel' | 'service';

/** What the one sheet of the app is showing. A row means editing it; without one it is a new entry. */
export type Task =
  | { view: 'vehicles' }
  | { view: 'fuel'; row?: FuelLog }
  | { view: 'service'; row?: ServiceLog }
  | { view: 'detail'; kind: EntryKind | 'reminder'; id: string }
  | { view: 'reminder'; row?: Reminder }
  | { view: 'done'; row: Reminder }
  | { view: 'vehicle'; row?: Vehicle };

/** A stored entry waiting for a yes before it is deleted. */
export type Removal = { table: 'fuel_logs'; row: FuelLog } | { table: 'service_logs'; row: ServiceLog } | { table: 'reminders'; row: Reminder };

export interface ShellApi {
  /** Vehicle switch and reminders bell, at the top of the main screens. Hidden on desktop (the sidebar has both). */
  topBar: ReactNode;
  /** Back link for pushed screens. */
  backBar: ReactNode;
  /** Offline, not saving, couldn't load… shown first on every screen's sheet. */
  banners: ReactNode;
  scope: VehicleScope | null;
  logKind: EntryKind;
  setLogKind: (k: EntryKind) => void;
  /** Opens the sheet, or changes what an open one shows. */
  open: (task: Task) => void;
  close: () => void;
  /** Asks before deleting an entry, over whatever the sheet shows. */
  askDelete: (removal: Removal) => void;
  /** "Keep": back to what the sheet showed, or closes it when the question was all there was. */
  keep: () => void;
  /** Shows an entry's details: in the side panel where there is room, otherwise in the sheet. */
  show: (kind: EntryKind | 'reminder', id: string) => void;
  /** The entry in the side panel; null means the first one. */
  selected: string | null;
  select: (id: string | null) => void;
  reload: () => Promise<void>;
  navigate: (r: Route) => void;
  /** Pops a pushed screen (browser history, so the system back gesture agrees). */
  back: () => void;
}

const ShellContext = createContext<ShellApi | null>(null);
export const ShellProvider = ShellContext.Provider;

export function useShell(): ShellApi {
  const v = useContext(ShellContext);
  if (!v) throw new Error('useShell must be used inside <ShellProvider>');
  return v;
}
