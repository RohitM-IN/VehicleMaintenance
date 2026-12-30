import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { IconCar, IconDownload, IconFile, IconGauge, IconSheet, IconUpload, IconUser } from '../components/icons';
import { prefersReducedMotion } from '../design/tokens';
import { findProblems, type Problem } from '../lib/checks';
import { isLocalMode, restoreAll, storageStatus, supabase } from '../lib/db';
import { fmtNum, fmtShortDate, today } from '../lib/format';
import { loadTheme, saveTheme, type Theme } from '../lib/theme';
import type { AllData, BackupFile } from '../lib/types';
import { distanceUnit, economyUnit, showDistance, showVolume, volumeUnit } from '../lib/units';
import { Banner, Button, GroupHeader, HeroTitle, ListGroup, Row, Screen, Segmented, Sheet, useIsWide, useToast } from '../ui';
import StorageSettings from './StorageSettings';
import { SheetDetail, round, vehicleLine } from './shared';
import Units from './Units';
import { useShell, type Sub } from './shell';

type Section = Exclude<Sub, 'reminders'>;
const TITLE: Record<Section, string> = { vehicles: 'Vehicles', units: 'Units', backup: 'Backup and restore', storage: 'Storage', account: 'Account' };

/** Everything that isn't daily use. A menu that opens pages on phones; menu and page side by side when there is room. */
export default function More({ data, sub }: { data: AllData; sub?: Section }) {
  const shell = useShell();
  const wide = useIsWide();
  const current: Section = sub === 'account' && isLocalMode ? 'vehicles' : (sub ?? 'vehicles');
  const page = {
    vehicles: <Vehicles data={data} titled={wide} />,
    units: <Units />,
    backup: <Backup data={data} />,
    storage: <Storage data={data} />,
    account: <Account />,
  }[current];

  if (sub && !wide)
    return (
      <Screen top={shell.backBar} banners={shell.banners} hero={<HeroTitle small title={TITLE[current]} />}>
        {page}
      </Screen>
    );
  return (
    <Screen top={shell.topBar} banners={shell.banners} hero={<HeroTitle title="More" />}>
      <div className="columns" data-split="start">
        <Menu vehicles={data.vehicles.length} current={wide ? current : undefined} />
        {wide && <div className="stack">{page}</div>}
      </div>
    </Screen>
  );
}

function Menu({ vehicles, current }: { vehicles: number; current?: Section }) {
  const { navigate } = useShell();
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const link = (sub: Section) => ({ title: TITLE[sub], selected: current === sub, chevron: true, onPress: () => navigate({ tab: 'more', sub }) });
  return (
    <div className="stack">
      <ListGroup label="General">
        <Row icon={<IconCar />} value={vehicles} {...link('vehicles')} />
        <Row icon={<IconGauge />} value={`${distanceUnit()}, ${economyUnit()}`} {...link('units')} />
      </ListGroup>
      <ListGroup title="Data">
        <Row icon={<IconDownload />} {...link('backup')} />
        {!isLocalMode && <Row icon={<IconUser />} {...link('account')} />}
      </ListGroup>
      <section className="ui-group">
        <GroupHeader title="Appearance" />
        <Segmented
          label="Appearance"
          value={theme}
          onChange={(t) => {
            setTheme(t);
            // The whole page crossfades to the other look where the browser can do that.
            const page = document as Document & { startViewTransition?: (update: () => void) => unknown };
            if (page.startViewTransition && !prefersReducedMotion()) page.startViewTransition(() => saveTheme(t));
            else saveTheme(t);
          }}
          options={[
            { value: 'auto', label: 'Automatic' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
        <p className="ui-note">Automatic follows your phone or computer.</p>
      </section>
    </div>
  );
}

function Vehicles({ data, titled }: { data: AllData; titled: boolean }) {
  const { open } = useShell();
  return (
    <div className="stack" data-tight>
      {data.vehicles.length > 0 && (
        <ListGroup title={titled ? 'Vehicles' : undefined} label="Vehicles">
          {data.vehicles.map((v) => (
            <Row
              key={v.id}
              icon={<IconCar />}
              title={v.name}
              subtitle={[v.archived && 'Archived', vehicleLine(v)].filter(Boolean).join(' · ') || 'No details yet'}
              onPress={() => open({ view: 'vehicle', row: v })}
              chevron
            />
          ))}
        </ListGroup>
      )}
      <Button variant="secondary" fullWidth onClick={() => open({ view: 'vehicle' })}>
        Add vehicle
      </Button>
    </div>
  );
}

function Backup({ data }: { data: AllData }) {
  const { reload } = useShell();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ data: AllData; when: string } | null>(null);
  const [restoring, setRestoring] = useState(false);

  const exportJson = () => {
    const backup: BackupFile = { app: 'vehicle-log', version: 1, exported_at: new Date().toISOString(), data };
    download(`vehicle-log-${today()}.json`, JSON.stringify(backup, null, 2), 'application/json');
  };

  const exportCsv = () => {
    const names = new Map(data.vehicles.map((v) => [v.id, v.name]));
    // In the units you use; the headings say which when they aren't the usual km and litres.
    const odo = (km: number) => (distanceUnit() === 'km' ? km : showDistance(Number(km)).toFixed(1));
    const amount = (litres: number) => (volumeUnit() === 'L' ? litres : showVolume(Number(litres)).toFixed(3));
    const lines = [['type', 'vehicle', 'date', distanceUnit() === 'km' ? 'odometer' : 'odometer (mi)', 'category', 'description', volumeUnit() === 'L' ? 'litres' : 'gallons', 'cost'].join(',')];
    for (const f of data.fuel_logs) lines.push(csv(['fuel', names.get(f.vehicle_id), f.date, odo(f.odometer), 'fuel', f.station ?? '', amount(f.litres), f.total_cost]));
    for (const s of data.service_logs) lines.push(csv(['service', names.get(s.vehicle_id), s.date, s.odometer != null ? odo(s.odometer) : '', s.category, s.title, '', s.cost]));
    download(`vehicle-log-${today()}.csv`, lines.join('\n'), 'text/csv');
  };

  /** Reads a .json backup and asks before overwriting anything. */
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as BackupFile;
      if (parsed.app !== 'vehicle-log' || !parsed.data) throw new Error('This file is not a Vehicle Log backup.');
      setPending({ data: parsed.data, when: parsed.exported_at.slice(0, 10) });
    } catch (ex) {
      toast({ message: `Couldn't read that file. ${(ex as Error).message}`, tone: 'error' });
    }
  };

  const restore = async () => {
    if (!pending) return;
    setRestoring(true);
    try {
      await restoreAll(pending.data);
      await reload();
      setPending(null);
      toast({ message: 'Backup restored' });
    } catch (ex) {
      toast({ message: `Couldn't restore the backup. ${(ex as Error).message}`, tone: 'error' });
    } finally {
      setRestoring(false);
    }
  };

  const save = <IconDownload size={20} />;

  return (
    <>
      <ListGroup
        title="Download a copy"
        footer={isLocalMode ? 'Your data lives in this browser. Clearing site data deletes it, so download a copy now and then.' : 'Your data lives in your Supabase project.'}
      >
        <Row icon={<IconFile />} title="Backup" subtitle="JSON, can be restored here" trailing={save} onPress={exportJson} />
        <Row icon={<IconSheet />} title="Spreadsheet" subtitle="CSV of fuel and service" trailing={save} onPress={exportCsv} />
      </ListGroup>
      <ListGroup title="Restore" footer="Matching entries are replaced. Nothing is deleted.">
        <Row icon={<IconUpload />} title="Restore from file" subtitle="JSON backup" onPress={() => input.current?.click()} chevron />
      </ListGroup>
      <input ref={input} type="file" accept="application/json,.json" hidden onChange={pick} />

      <Sheet open={pending !== null} onClose={() => setPending(null)}>
        {pending && (
          <SheetDetail
            media={round(<IconUpload />)}
            title="Restore this backup?"
            subtitle={pending.when ? `Exported ${fmtShortDate(pending.when)}` : undefined}
            note="Matching entries are replaced with the backup version. Nothing is deleted."
            items={[
              { label: 'Vehicles', value: fmtNum(pending.data.vehicles.length) },
              { label: 'Fill-ups', value: fmtNum(pending.data.fuel_logs.length) },
              { label: 'Service entries', value: fmtNum(pending.data.service_logs.length) },
              { label: 'Reminders', value: fmtNum(pending.data.reminders.length) },
            ]}
            actions={
              <>
                <Button loading={restoring} onClick={restore}>
                  Restore
                </Button>
                <Button variant="secondary" disabled={restoring} onClick={() => setPending(null)}>
                  Cancel
                </Button>
              </>
            }
          />
        )}
      </Sheet>
    </>
  );
}

/** Opens the form of an entry that needs correcting. */
function useCorrect() {
  const { open } = useShell();
  return (p: Problem) => {
    if (p.table === 'vehicles') open({ view: 'vehicle', row: p.row });
    else if (p.table === 'fuel_logs') open({ view: 'fuel', row: p.row });
    else if (p.table === 'service_logs') open({ view: 'service', row: p.row });
    else open({ view: 'reminder', row: p.row });
  };
}

const problemTitle = (p: Problem) =>
  p.table === 'vehicles'
    ? p.row.name || 'Vehicle'
    : p.table === 'fuel_logs'
      ? `Fill-up, ${fmtShortDate(p.row.date)}`
      : p.row.title || (p.table === 'reminders' ? 'Reminder' : 'Service entry');

function Storage({ data }: { data: AllData }) {
  const correct = useCorrect();
  const problems = findProblems(data);
  return (
    <>
      {isLocalMode && !storageStatus.persistent && storageStatus.reason && <Banner tone="warning">Not saving to this device right now: {storageStatus.reason}.</Banner>}
      {problems.length > 0 && (
        <ListGroup title="Entries to check" footer="They are kept as they are until you correct them.">
          {problems.map((p) => (
            <Row key={p.row.id} title={problemTitle(p)} subtitle={p.message} onPress={() => correct(p)} chevron />
          ))}
        </ListGroup>
      )}
      <StorageSettings data={data} />
    </>
  );
}

function Account() {
  const [email, setEmail] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    supabase?.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);
  return (
    <>
      <ListGroup title="Signed in" footer="Signing out keeps your data in Supabase.">
        <Row icon={<IconUser />} title="Email" subtitle={email ?? '…'} />
      </ListGroup>
      <Button variant="destructive" fullWidth onClick={() => setAsking(true)}>
        Sign out
      </Button>
      <Sheet open={asking} onClose={() => setAsking(false)}>
        <SheetDetail
          media={round(<IconUser />)}
          title="Sign out?"
          note="Your data stays in Supabase. You can sign in again any time."
          actions={
            <>
              <Button onClick={() => supabase?.auth.signOut()}>Sign out</Button>
              <Button variant="secondary" onClick={() => setAsking(false)}>
                Cancel
              </Button>
            </>
          }
        />
      </Sheet>
    </>
  );
}

function csv(values: unknown[]) {
  return values
    .map((v) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    })
    .join(',');
}

function download(name: string, content: string | Uint8Array, type: string) {
  const url = URL.createObjectURL(new Blob([content as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
