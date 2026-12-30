import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Session } from '@supabase/supabase-js';
import { IconAlert, IconBell, IconCar, IconChart, IconChevronDown, IconChevronLeft, IconHome, IconList, IconMore } from './components/icons';
import { fuelEfficiency } from './lib/calc';
import { applyPendingCopy, initDb, isLocalMode, listAll, onExternalChange, storageStatus, supabase } from './lib/db';
import { loadSnapshot, saveSnapshot } from './lib/snapshot';
import type { AllData } from './lib/types';
import { currencySign } from './lib/format';
import { distanceUnit, economyUnit, useUnits } from './lib/units';
import { EntryForm } from './screens/EntryForm';
import Home from './screens/Home';
import Log from './screens/Log';
import { DoneForm, ReminderForm } from './screens/ReminderForm';
import Reminders from './screens/Reminders';
import { ScreenTransition, type TransitionKind } from './screens/ScreenTransition';
import { VehicleForm, VehiclePicker } from './screens/VehicleForm';
import { DeleteEntry, EMPTY_DATA, SheetDetail, reminderRows, useDetails, vehicleLine, type VehicleScope } from './screens/shared';
import { ShellProvider, useShell, type EntryKind, type Removal, type Route, type ShellApi, type Sub, type Tab, type Task } from './screens/shell';
import {
  AppNav,
  Banner,
  Button,
  CompletionProvider,
  ContextMenuProvider,
  EmptyState,
  IconButton,
  PullToRefresh,
  Screen,
  Sheet,
  SheetBody,
  SheetHead,
  Skeleton,
  SkeletonCard,
  ToastProvider,
  loadMotionWhenIdle,
  useDelayedFlag,
  useHasInspector,
  useIsDesktop,
  useIsWide,
  useShortcuts,
  whenLayersClosed,
  haptic,
  type DetailProps,
} from './ui';
import { beginRouteChange, getEnterScroll, savedScroll } from './ui/leaveScroll';

// Rarely used screens load on demand (and are prefetched when the browser is idle, below), so the
// first screen's bundle stays small.
const Auth = lazy(() => import('./screens/Auth'));
const Reports = lazy(() => import('./screens/Reports'));
const StorageSettings = lazy(() => import('./screens/StorageSettings'));
const More = lazy(() => import('./screens/More'));

const VEHICLE_KEY = 'vehicle-log:selected';
const TAB_KEY = 'vehicle-log:tab';
const LOG_KEY = 'vehicle-log:log-kind';
const TABS: Tab[] = ['home', 'log', 'reports', 'more'];
const MORE_SUBS: Sub[] = ['vehicles', 'units', 'backup', 'storage', 'account'];

function remembered(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* per-device convenience only */
  }
}

/** Reads the route from the URL hash. Old hashes (#overview, #fuel, #settings …) still land somewhere sensible. */
function parseRoute(): Route {
  const [a, b] = window.location.hash.slice(1).split('/');
  const legacy: Record<string, Route> = {
    overview: { tab: 'home' },
    fuel: { tab: 'log' },
    service: { tab: 'log' },
    settings: { tab: 'more' },
    // Reminders used to be a tab; it is now a pushed screen opened from the header bell.
    reminders: { tab: 'home', sub: 'reminders' },
  };
  if (legacy[a]) return legacy[a];
  if (a === 'more' && b === 'reports') return { tab: 'reports' };
  if (TABS.includes(a as Tab)) {
    const sub = b === 'reminders' ? 'reminders' : a === 'more' && MORE_SUBS.includes(b as Sub) ? (b as Sub) : undefined;
    return { tab: a as Tab, sub };
  }
  const last = remembered(TAB_KEY);
  return { tab: TABS.includes(last as Tab) ? (last as Tab) : 'home' };
}

/** Tabs crossfade; going deeper pushes; coming back pops. */
function kindOf(from: Route, to: Route): TransitionKind {
  if (from.tab !== to.tab) return 'tab';
  const a = from.sub ? 1 : 0;
  const b = to.sub ? 1 : 0;
  if (b > a || (b === a && b === 1 && from.sub !== to.sub)) return 'push';
  if (b < a) return 'back';
  return 'tab';
}

const hashOf = (r: Route) => `#${r.tab}${r.sub ? `/${r.sub}` : ''}`;

function useOnline(): boolean {
  return useSyncExternalStore(
    (notify) => {
      window.addEventListener('online', notify);
      window.addEventListener('offline', notify);
      return () => {
        window.removeEventListener('online', notify);
        window.removeEventListener('offline', notify);
      };
    },
    () => navigator.onLine,
    () => true
  );
}

export default function App() {
  return (
    <ToastProvider>
      <CompletionProvider>
        <ContextMenuProvider>
          <Root />
        </ContextMenuProvider>
      </CompletionProvider>
    </ToastProvider>
  );
}

function Root() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(isLocalMode);
  const [initError, setInitError] = useState<string | null>(null);
  // On-device mode paints the last known data on the first frame; the real read replaces it.
  const [snapshot] = useState(() => (isLocalMode ? loadSnapshot() : null));
  const [data, setData] = useState<AllData>(snapshot ?? EMPTY_DATA);
  const [loading, setLoading] = useState(!snapshot);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nav, setNav] = useState<{ route: Route; kind: TransitionKind }>(() => ({ route: parseRoute(), kind: 'tab' }));
  const route = nav.route;
  const routeRef = useRef(route);
  const go = useCallback((next: Route, animated = true) => {
    const from = routeRef.current;
    const kind = kindOf(from, next);
    beginRouteChange(hashOf(from), hashOf(next), kind === 'back');
    routeRef.current = next;
    setNav({ route: next, kind: animated ? kind : 'none' });
  }, []);
  // After the new screen is on the page, before it is painted: to the top, or back to where you were.
  useLayoutEffect(() => {
    window.scrollTo(0, getEnterScroll()); // in braces: newer browsers return a promise, which is not a cleanup
  }, [nav]);
  const [vehicleId, setVehicleId] = useState<string | null>(remembered(VEHICLE_KEY));
  const [task, setTask] = useState<Task | null>(null);
  /** The delete question. It covers the task, which stays as it was in case the answer is Keep. */
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [logKind, setLogKindState] = useState<EntryKind>(() => (remembered(LOG_KEY) === 'service' ? 'service' : 'fuel'));
  const [storageSheet, setStorageSheet] = useState(false);
  const wide = useIsWide();
  const desktop = useIsDesktop();
  const inspector = useHasInspector();
  const online = useOnline();
  useUnits(); // a change repaints every figure

  // Open storage before anything reads from it (started early from main.tsx; this just awaits it).
  const [dbReady, setDbReady] = useState(false);
  useEffect(() => {
    initDb()
      .then(() => setDbReady(true))
      .catch((e) => setInitError((e as Error).message));
  }, []);

  useEffect(() => {
    if (isLocalMode || !dbReady || !supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [dbReady]);

  const signedIn = isLocalMode ? dbReady || !!snapshot : !!session;

  const reload = useCallback(async () => {
    try {
      const fresh = await listAll();
      setData(fresh);
      // A temporary copy must not replace the picture of the real data.
      if (isLocalMode && storageStatus.persistent) saveSnapshot(fresh);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!signedIn || !dbReady) return;
    // Import data parked by Storage "copy my data" before the first read.
    applyPendingCopy()
      .then((msg) => msg && setNotice(msg))
      .finally(reload);
  }, [signedIn, dbReady, reload]);

  // Fetch the on-demand screens once the first screen is up and the browser is idle.
  useEffect(() => {
    if (!signedIn) return;
    // The animation code arrives once the first screen is up; it is also requested on demand.
    loadMotionWhenIdle();
    const run = () => {
      void import('./screens/Reports');
      void import('./screens/More');
      void import('./screens/StorageSettings');
    };
    const idle = (window as unknown as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    const id = idle ? idle(run) : window.setTimeout(run, 1500);
    return () => (idle ? undefined : window.clearTimeout(id));
  }, [signedIn]);

  // Refresh when returning to the app so edits made on another device show up.
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && signedIn && dbReady && reload();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [signedIn, dbReady, reload]);

  // On-device mode: another tab wrote something, so show it here too.
  useEffect(() => {
    if (!isLocalMode || !dbReady) return;
    return onExternalChange(() => void reload());
  }, [dbReady, reload]);

  // System back / edge swipe: follow the hash.
  useEffect(() => {
    // Back (button, edge swipe, Android system back) arrives as a popstate. The browser would restore the
    // old scroll position mid-transition, so the screen animating out jumps. Take over: same as navigate().
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    // Some browsers slide the page themselves on an edge swipe; animating it again would show it twice.
    const onPop = (e: PopStateEvent & { hasUAVisualTransition?: boolean }) => go(parseRoute(), !e.hasUAVisualTransition);
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.history.scrollRestoration = previous;
    };
  }, [go]);

  const navigate = useCallback((r: Route) => {
    // With menu and page side by side, More's pages are not steps to go back through.
    const push = !!r.sub && !(wide && r.sub !== 'reminders');
    whenLayersClosed(() => (push ? window.history.pushState({ pushed: true }, '', hashOf(r)) : window.history.replaceState(null, '', hashOf(r))));
    remember(TAB_KEY, r.tab);
    go(r);
  }, [go, wide]);

  const back = useCallback(() => {
    if (window.history.state?.pushed) window.history.back();
    else navigate({ tab: route.tab });
  }, [navigate, route.tab]);

  const activeVehicles = useMemo(() => data.vehicles.filter((v) => !v.archived), [data.vehicles]);
  const vehicle = activeVehicles.find((v) => v.id === vehicleId) ?? activeVehicles[0] ?? null;

  const selectVehicle = useCallback((id: string) => {
    setVehicleId(id);
    setSelected(null);
    remember(VEHICLE_KEY, id);
    go(routeRef.current); // the other vehicle's screen comes in like a tab
  }, [go]);

  const scope = useMemo<VehicleScope | null>(
    () =>
      vehicle
        ? {
            vehicle,
            fuel: data.fuel_logs.filter((f) => f.vehicle_id === vehicle.id),
            service: data.service_logs.filter((s) => s.vehicle_id === vehicle.id),
            reminders: data.reminders.filter((r) => r.vehicle_id === vehicle.id),
          }
        : null,
    [vehicle, data]
  );

  const overdue = useMemo(() => (scope ? reminderRows(scope).filter((x) => x.s.state === 'overdue').length : 0), [scope]);

  const setLogKind = useCallback((k: EntryKind) => {
    setLogKindState(k);
    remember(LOG_KEY, k);
  }, []);
  const close = useCallback(() => {
    setTask(null);
    setRemoval(null);
  }, []);
  const askDelete = (r: Removal) => {
    haptic('warning');
    // What is about to be covered must not keep the focus; the sheet then takes it.
    if (task) (document.activeElement as HTMLElement | null)?.blur();
    setRemoval(r);
  };
  const keep = () => setRemoval(null);
  const goReminders = () => navigate({ tab: route.tab, sub: 'reminders' });

  /** Rows open their details beside the list where there is a panel, and in the sheet everywhere else. */
  const show = (kind: EntryKind | 'reminder', id: string) => {
    const panel = kind === 'reminder' || !desktop ? wide : inspector;
    if (!panel) return setTask({ view: 'detail', kind, id });
    setSelected(id);
    if (kind === 'reminder') {
      if (route.sub !== 'reminders') goReminders();
    } else {
      setLogKind(kind);
      if (route.tab !== 'log' || route.sub) navigate({ tab: 'log' });
    }
  };

  // The one add button (and N) adds what the screen in view is about.
  const adds: { label: string; task: Task } =
    !scope || route.sub === 'vehicles'
      ? { label: 'Add vehicle', task: { view: 'vehicle' } }
      : route.sub === 'reminders'
        ? { label: 'Add reminder', task: { view: 'reminder' } }
        : { label: 'Add entry', task: { view: route.tab === 'log' ? logKind : 'fuel' } };

  const ready = signedIn && !loading;
  useShortcuts(
    {
      n: () => setTask(adds.task),
      s: () => scope && setTask({ view: 'service' }),
      '1': () => navigate({ tab: 'home' }),
      '2': () => navigate({ tab: 'log' }),
      '3': () => navigate({ tab: 'reports' }),
      '4': () => navigate({ tab: 'more' }),
      r: () => scope && goReminders(),
    },
    ready
  );

  const booting = !authReady || (isLocalMode && !dbReady && !snapshot && !initError);

  const storageDialog = (
    <Sheet open={storageSheet} onClose={() => setStorageSheet(false)}>
      <SheetHead title="Storage" />
      <SheetBody>
        <Suspense fallback={null}>
          <StorageSettings />
        </Suspense>
      </SheetBody>
    </Sheet>
  );

  /* ---------------------------------------------------------- pre-app states */

  if (initError)
    return (
      <main className="app">
        <Screen center hero={<h1 className="wordmark">Vehicle Log</h1>}>
          <EmptyState
            icon={<IconAlert size={24} />}
            title="Couldn't open your data"
            message="Close any other Vehicle Log tabs, then reload. Your data is still on this device."
            action={{ label: 'Reload', onPress: () => window.location.reload() }}
          />
          <Button variant="secondary" fullWidth onClick={() => setStorageSheet(true)}>
            Change storage
          </Button>
          <details className="details">
            <summary>Details</summary>
            <p>{initError}</p>
          </details>
        </Screen>
        {storageDialog}
      </main>
    );

  if (booting) return <div className="app"><Loading /></div>;

  if (!signedIn)
    return (
      <Suspense fallback={null}>
        <Auth onStorage={() => setStorageSheet(true)} />
        {storageDialog}
      </Suspense>
    );

  /* ---------------------------------------------------------------- shell */

  const topBar = scope && (
    <div className="topbar">
      <button type="button" className="ui-plain switch" aria-label={`Switch vehicle, current: ${scope.vehicle.name}`} onClick={() => setTask({ view: 'vehicles' })}>
        <span>{scope.vehicle.name}</span>
        <IconChevronDown size={18} />
      </button>
      <span className="bell">
        <IconButton label={overdue ? `Reminders, ${overdue} overdue` : 'Reminders'} tone="hero" icon={<IconBell size={20} />} onClick={goReminders} />
        {overdue > 0 && <span className="bell-dot" aria-hidden="true" />}
      </span>
    </div>
  );
  const backBar = (
    <button type="button" className="ui-plain back" onClick={back}>
      <IconChevronLeft size={20} />
      {route.sub === 'reminders' ? 'Back' : 'More'}
    </button>
  );

  const unsaved = isLocalMode && !storageStatus.persistent;
  const offline = !isLocalMode && !online;
  const banners = (unsaved || offline || notice || error) && (
    <div className="stack" data-tight>
      {unsaved && (
          <Banner tone="warning" action={{ label: 'Back up now', onPress: () => navigate({ tab: 'more', sub: 'backup' }) }}>
            Not saving to this device right now. Anything you add will be lost when you close the app.
          </Banner>
      )}
      {offline && <Banner tone="offline">You're offline. Changes can't be saved until you reconnect.</Banner>}
      {notice && (
        <Banner tone="info" onDismiss={() => setNotice(null)}>
          {notice}
        </Banner>
      )}
      {error && (
        <Banner tone="error" action={{ label: 'Retry', onPress: reload }}>
          Couldn't load your latest entries.
        </Banner>
      )}
    </div>
  );

  const screenFor = (route: Route) => {
    if (route.tab === 'more' && route.sub !== 'reminders') return <More data={data} sub={route.sub} />;
    if (loading) return <Loading />;
    if (!scope && error) return <Failed onRetry={reload} />;
    if (!scope) return <Welcome archived={data.vehicles.length > 0} />;
    if (route.sub === 'reminders') return <Reminders scope={scope} />;
    if (route.tab === 'log') return <Log scope={scope} />;
    if (route.tab === 'reports') return <Reports scope={scope} />;
    return <Home scope={scope} />;
  };

  // Beside its menu, a page of More is part of the same screen.
  const pushed = !!route.sub && !(wide && route.sub !== 'reminders');
  const shell: ShellApi = { topBar, backBar, banners, scope, logKind, setLogKind, open: setTask, close, askDelete, keep, show, selected, select: setSelected, reload, navigate, back };

  return (
    <ShellProvider value={shell}>
      <div className="app">
        <AppNav<Tab | 'reminders'>
          items={[
            { id: 'home', label: 'Home', icon: IconHome },
            { id: 'log', label: 'Log', icon: IconList },
            { id: 'reports', label: 'Reports', icon: IconChart },
            { id: 'reminders', label: 'Reminders', icon: IconBell, badge: overdue, sideOnly: true },
            { id: 'more', label: 'More', icon: IconMore },
          ]}
          value={{ tab: route.tab, side: route.sub === 'reminders' ? 'reminders' : route.tab }}
          onSelect={(id) => {
            if (id === 'reminders') {
              if (route.sub !== 'reminders') goReminders();
            } else if (id !== route.tab) navigate({ tab: id });
            else if (window.scrollY > 4) window.scrollTo({ top: 0, behavior: 'smooth' });
            else if (pushed) back();
          }}
          add={{ label: adds.label, onPress: () => setTask(adds.task), disabled: !ready }}
          sidebarHeader={
            scope ? (
              <button type="button" className="ui-plain side-switch" aria-label={`Switch vehicle, current: ${scope.vehicle.name}`} onClick={() => setTask({ view: 'vehicles' })}>
                <span>
                  <b>{scope.vehicle.name}</b>
                  <small>{vehicleLine(scope.vehicle)}</small>
                </span>
                <IconChevronDown size={18} />
              </button>
            ) : (
              <div className="side-switch">
                <span>
                  <b>Vehicle Log</b>
                </span>
              </div>
            )
          }
        />
        <main className="main">
          {/* Keyed per vehicle too: filters and the picked month belong to the vehicle in view. */}
          <ScreenTransition
            routeKey={`${route.tab}/${pushed ? route.sub : ''}/${route.tab === 'more' ? '' : (scope?.vehicle.id ?? '')}`}
            kind={nav.kind}
            pushed={pushed}
            under={() => ({ screen: <Suspense fallback={null}>{screenFor({ tab: route.tab })}</Suspense>, scroll: savedScroll(hashOf({ tab: route.tab })) })}
            onBack={back}
          >
            <Suspense fallback={null}>{screenFor(route)}</Suspense>
          </ScreenTransition>
        </main>
        <PullToRefresh onRefresh={reload} />
        <Sheet open={task !== null || removal !== null} onClose={close} label={task && (task.view === 'fuel' || task.view === 'service') && !task.row ? 'Add entry' : undefined}>
          {removal && <DeleteEntry removal={removal} />}
          {task && (
            <div className="sheet-task" hidden={removal !== null}>
              <TaskView
                task={task}
                data={data}
                onSelectVehicle={selectVehicle}
                onCreated={(id) => {
                  selectVehicle(id);
                  navigate({ tab: 'home' });
                }}
              />
            </div>
          )}
        </Sheet>
      </div>
    </ShellProvider>
  );
}

/** What the sheet shows. Keyed by task, so moving from an entry's details to its form starts the form fresh. */
function TaskView({ task, data, onSelectVehicle, onCreated }: { task: Task; data: AllData; onSelectVehicle: (id: string) => void; onCreated: (id: string) => void }) {
  const { scope } = useShell();
  switch (task.view) {
    case 'vehicles':
      return <VehiclePicker vehicles={data.vehicles.filter((v) => !v.archived)} selectedId={scope?.vehicle.id ?? null} onSelect={onSelectVehicle} />;
    case 'vehicle': {
      const id = task.row?.id;
      const count = [data.fuel_logs, data.service_logs, data.reminders].reduce((n, rows) => n + (rows as { vehicle_id: string }[]).filter((r) => r.vehicle_id === id).length, 0);
      return <VehicleForm row={task.row} entryCount={count} onCreated={onCreated} />;
    }
  }
  if (!scope) return null;
  switch (task.view) {
    case 'fuel':
    case 'service':
      return <EntryForm key={task.row?.id ?? 'new'} scope={scope} start={task.view} row={task.row} />;
    case 'detail':
      return <Detail kind={task.kind} id={task.id} scope={scope} />;
    case 'reminder':
      return <ReminderForm key={task.row?.id ?? 'new'} scope={scope} row={task.row} />;
    case 'done':
      return <DoneForm scope={scope} row={task.row} />;
  }
}

function Detail({ kind, id, scope }: { kind: EntryKind | 'reminder'; id: string; scope: VehicleScope }) {
  const details = useDetails();
  const find = (): DetailProps | null => {
    if (kind === 'reminder') {
      const row = reminderRows(scope).find((x) => x.r.id === id);
      return row ? details.reminder(row) : null;
    }
    if (kind === 'fuel') {
      const row = fuelEfficiency(scope.fuel).find((r) => r.id === id);
      return row ? details.fuel(row) : null;
    }
    const row = scope.service.find((r) => r.id === id);
    return row ? details.service(row) : null;
  };
  // A deleted entry keeps its last content while the sheet slides away.
  const shown = useRef<DetailProps | null>(null);
  shown.current = find() ?? shown.current;
  return shown.current && <SheetDetail {...shown.current} />;
}

/** The frame of Home while data loads. Placeholders only show if it takes long enough to notice. */
function Loading() {
  const slow = useDelayedFlag(true);
  return (
    <div className="ui-screen-layer" aria-busy="true" aria-label="Loading">
      <Screen
        hero={
          <div className="hero-home" style={{ minHeight: 320 }}>
            {slow && (
              <div>
                <Skeleton tone="hero" w="236px" h="62px" radius="var(--radius-capsule)" />
              </div>
            )}
          </div>
        }
      >
        {slow && (
          <div className="columns">
            <SkeletonCard h="148px" />
            <SkeletonCard h="296px" />
          </div>
        )}
      </Screen>
    </div>
  );
}

const wordmark = (
  <>
    <h1 className="wordmark">Vehicle Log</h1>
    <p className="hero-sub">Fuel, service and reminders in one place.</p>
  </>
);

function Welcome({ archived }: { archived: boolean }) {
  const { banners, open, navigate } = useShell();
  return (
    <Screen hero={wordmark} banners={banners}>
      <EmptyState
        icon={<IconCar size={24} />}
        title={archived ? 'No active vehicle' : 'Add your first vehicle'}
        message={archived ? 'Your vehicles are archived. Add one, or bring one back in More.' : 'Then log fuel, services and reminders.'}
        action={{ label: 'Add vehicle', onPress: () => open({ view: 'vehicle' }) }}
      />
      <Button variant="tertiary" fullWidth onClick={() => navigate({ tab: 'more', sub: 'units' })}>
        Units: {distanceUnit()}, {economyUnit()}, {currencySign()}
      </Button>
      {archived && (
        <Button variant="tertiary" fullWidth onClick={() => navigate({ tab: 'more', sub: 'vehicles' })}>
          Show archived vehicles
        </Button>
      )}
    </Screen>
  );
}

function Failed({ onRetry }: { onRetry: () => void }) {
  return (
    <Screen hero={wordmark}>
      <EmptyState icon={<IconAlert size={24} />} title="Couldn't load your data" message="Check your connection, then try again." action={{ label: 'Retry', onPress: onRetry }} />
    </Screen>
  );
}
