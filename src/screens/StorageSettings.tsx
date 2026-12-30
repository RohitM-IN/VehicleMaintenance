import { useState, type FormEvent } from 'react';
import { findProblems } from '../lib/checks';
import { loadConfig, saveConfig, type BackendKind } from '../lib/config';
import { discardPendingCopy, isLocalMode, stashDataForSwitch } from '../lib/db';
import type { ConflictStrategy } from '../lib/merge';
import type { AllData } from '../lib/types';
import { Banner, Button, FieldCard, GroupHeader, Segmented, TextField, Toggle } from '../ui';

/** Columns the app reads and writes; a Supabase project missing any of them has an outdated schema. */
const REQUIRED_COLUMNS: Record<string, string> = {
  vehicles: 'id,name,make,model,year,plate,fuel_type,start_odometer,archived,created_at',
  fuel_logs: 'id,vehicle_id,date,odometer,litres,total_cost,full_tank,remaining_litres,station,notes,created_at',
  service_logs: 'id,vehicle_id,date,odometer,category,title,cost,vendor,notes,created_at',
  reminders: 'id,vehicle_id,title,interval_km,interval_months,last_done_date,last_done_odometer,notes,created_at',
};

/** Chooses where data lives: on this device (IndexedDB) or in the user's own Supabase project. */
export default function StorageSettings({ data }: { data?: AllData }) {
  const saved = loadConfig();
  const [backend, setBackend] = useState<BackendKind>(saved.backend);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [copy, setCopy] = useState(true);
  const [strategy, setStrategy] = useState<ConflictStrategy>('keep');
  const switching = backend !== (isLocalMode ? 'local' : 'supabase');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const supabaseUrl = String(f.get('url') ?? '').trim();
    const supabaseKey = String(f.get('key') ?? '').trim();
    if (backend === 'supabase' && (!/^https?:\/\/\S+/.test(supabaseUrl) || !supabaseKey)) {
      setMsg('Enter your project URL and anon key.');
      return;
    }
    if (backend === 'supabase' && switching && copy && data && findProblems(data).length) {
      setMsg('Supabase would refuse the entries listed above. Correct them first, then copy your data.');
      return;
    }
    setBusy(true);
    setMsg(null);
    if (backend === 'supabase') {
      const { createClient } = await import('@supabase/supabase-js');
      const client = createClient(supabaseUrl, supabaseKey);
      try {
        // A missing table or column errors; a reachable project with RLS just returns no rows.
        for (const [table, cols] of Object.entries(REQUIRED_COLUMNS)) {
          const { error } = await client.from(table).select(cols).limit(1);
          if (error) throw new Error(error.message);
        }
      } catch (ex) {
        const err = ex as Error;
        setMsg(
          /column/i.test(err.message)
            ? `Connected, but that project's schema is out of date (${err.message}). Run the latest supabase/schema.sql in its SQL editor, then try again.`
            : `Couldn't connect. ${err.message}. Did you run supabase/schema.sql in that project?`
        );
        setBusy(false);
        return;
      }
    }
    discardPendingCopy();
    if (switching && copy) {
      try {
        await stashDataForSwitch(strategy);
      } catch (ex) {
        setMsg(`Couldn't read your current data to copy it. ${(ex as Error).message}. Turn off "Copy my data" to switch anyway, then restore from a backup file.`);
        setBusy(false);
        return;
      }
    }
    saveConfig({ backend, supabaseUrl, supabaseKey });
    window.location.reload();
  }

  return (
    <form noValidate className="stack" onSubmit={submit}>
      <section className="ui-group">
        <GroupHeader title="Where your data lives" />
        <Segmented
          label="Where your data lives"
          value={backend}
          onChange={(b) => {
            setBackend(b);
            setMsg(null);
          }}
          options={[
            { value: 'local', label: 'This device' },
            { value: 'supabase', label: 'Supabase' },
          ]}
        />
        <p className="ui-note">
          {backend === 'local' ? 'Private, works offline, no account. Stored in this browser.' : 'Sign in and sync across devices, using your own Supabase project.'}
        </p>
      </section>
      {backend === 'supabase' && (
        <FieldCard>
          <TextField stack label="Project URL" name="url" type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://xxxx.supabase.co" defaultValue={saved.supabaseUrl} />
          <TextField stack label="Anon (public) key" name="key" autoCapitalize="none" autoCorrect="off" placeholder="Paste the key" defaultValue={saved.supabaseKey} />
        </FieldCard>
      )}
      {switching ? (
        <>
          <FieldCard footer={backend === 'supabase' && copy ? 'Your data is imported after you sign in.' : undefined}>
            <Toggle label="Copy my data" description="Copies once. The old copy is left untouched." checked={copy} onChange={(e) => setCopy(e.target.checked)} />
          </FieldCard>
          {copy && (
            <section className="ui-group">
              <GroupHeader title="If an entry is already there" />
              <Segmented
                label="If an entry is already there"
                value={strategy}
                onChange={setStrategy}
                options={[
                  { value: 'keep', label: 'Keep it' },
                  { value: 'overwrite', label: 'Replace it' },
                ]}
              />
            </section>
          )}
        </>
      ) : (
        <p className="ui-note">Download a backup before you change this.</p>
      )}
      {msg && <Banner tone="error">{msg}</Banner>}
      <Button type="submit" size="large" fullWidth loading={busy}>
        {backend === 'supabase' ? 'Test and save' : 'Save'}
      </Button>
    </form>
  );
}
