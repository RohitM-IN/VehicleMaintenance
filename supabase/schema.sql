-- Vehicle Log schema. In Supabase: SQL Editor -> New query -> paste -> Run.
-- Safe to run again on an existing project to bring it up to date: no entry is changed or deleted.
-- Every row belongs to the signed-in user; row-level security keeps users isolated.

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  make text,
  model text,
  year int,
  plate text,
  fuel_type text default 'petrol',
  start_odometer numeric not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.fuel_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  vehicle_id uuid not null references public.vehicles on delete cascade,
  date date not null,
  odometer numeric not null,
  litres numeric not null,
  total_cost numeric not null default 0,
  full_tank boolean not null default true,
  remaining_litres numeric,
  station text,
  notes text,
  created_at timestamptz not null default now()
);
-- For databases created before remaining_litres existed (safe to re-run):
alter table public.fuel_logs add column if not exists remaining_litres numeric;

create table if not exists public.service_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  vehicle_id uuid not null references public.vehicles on delete cascade,
  date date not null,
  odometer numeric,
  category text not null default 'service',
  title text not null,
  cost numeric not null default 0,
  vendor text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  vehicle_id uuid not null references public.vehicles on delete cascade,
  title text not null,
  interval_km numeric,
  interval_months int,
  last_done_date date,
  last_done_odometer numeric,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists fuel_logs_vehicle_idx on public.fuel_logs (vehicle_id, date);
create index if not exists service_logs_vehicle_idx on public.service_logs (vehicle_id, date);
create index if not exists reminders_vehicle_idx on public.reminders (vehicle_id);

-- Every query is limited to the signed-in user and sorted by creation.
create index if not exists vehicles_user_idx on public.vehicles (user_id, created_at);
create index if not exists fuel_logs_user_idx on public.fuel_logs (user_id, created_at);
create index if not exists service_logs_user_idx on public.service_logs (user_id, created_at);
create index if not exists reminders_user_idx on public.reminders (user_id, created_at);
-- An entry can only belong to a vehicle of the same user.
create unique index if not exists vehicles_id_user_idx on public.vehicles (id, user_id);

-- The rules of src/lib/checks.ts. "not valid" means they apply to what is saved from now on;
-- entries already there stay as they are, and the app lists them under More -> Storage.
do $$
declare c record;
begin
  for c in
    select * from (values
      ('vehicles', 'vehicles_name_ok', $c$check (btrim(name) <> '')$c$),
      ('vehicles', 'vehicles_start_odometer_ok', 'check (start_odometer >= 0)'),
      ('fuel_logs', 'fuel_logs_odometer_ok', 'check (odometer >= 0)'),
      ('fuel_logs', 'fuel_logs_litres_ok', 'check (litres > 0)'),
      ('fuel_logs', 'fuel_logs_total_cost_ok', 'check (total_cost >= 0)'),
      ('fuel_logs', 'fuel_logs_remaining_litres_ok', 'check (remaining_litres >= 0)'),
      ('service_logs', 'service_logs_title_ok', $c$check (btrim(title) <> '')$c$),
      ('service_logs', 'service_logs_odometer_ok', 'check (odometer >= 0)'),
      ('service_logs', 'service_logs_cost_ok', 'check (cost >= 0)'),
      ('reminders', 'reminders_title_ok', $c$check (btrim(title) <> '')$c$),
      ('reminders', 'reminders_interval_km_ok', 'check (interval_km > 0)'),
      ('reminders', 'reminders_interval_months_ok', 'check (interval_months > 0)'),
      ('reminders', 'reminders_last_done_odometer_ok', 'check (last_done_odometer >= 0)'),
      ('fuel_logs', 'fuel_logs_own_vehicle', 'foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade'),
      ('service_logs', 'service_logs_own_vehicle', 'foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade'),
      ('reminders', 'reminders_own_vehicle', 'foreign key (vehicle_id, user_id) references public.vehicles (id, user_id) on delete cascade')
    ) as rules (tbl, name, rule)
  loop
    if not exists (select 1 from pg_constraint where conname = c.name and conrelid = format('public.%I', c.tbl)::regclass) then
      execute format('alter table public.%I add constraint %I %s not valid', c.tbl, c.name, c.rule);
    end if;
  end loop;
end $$;

do $$
declare t text;
begin
  foreach t in array array['vehicles', 'fuel_logs', 'service_logs', 'reminders'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())',
      t
    );
  end loop;
end $$;
