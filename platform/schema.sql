-- Extension of the existing Rifzki ID database. No identity tables are changed.
create schema if not exists rifzki_status;
grant usage on schema rifzki_status to rifzki_identity_app;
revoke all on schema rifzki_status from public, anon, authenticated;
create table if not exists rifzki_status.services (
 id uuid primary key default gen_random_uuid(), slug text unique not null, name text not null,
 url text not null, group_name text not null default 'Services', description text not null default '',
 enabled boolean not null default true, is_public boolean not null default true,
 expected_min integer not null default 200, expected_max integer not null default 399,
 timeout_ms integer not null default 10000, failure_threshold integer not null default 2,
 version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(expected_min between 100 and 599 and expected_max between expected_min and 599),
 check(timeout_ms between 2000 and 20000), check(failure_threshold between 1 and 5)
);
create table if not exists rifzki_status.runs (
 id text primary key, cycle_at timestamptz not null, completed_at timestamptz not null default now(),
 request_hash text not null, check_count integer not null, failure_count integer not null,
 source text not null default 'github-actions', duration_ms integer not null default 0
);
create unique index if not exists status_unique_enabled_target on rifzki_status.services(url) where enabled;
create index if not exists status_runs_completed on rifzki_status.runs(completed_at desc);
create table if not exists rifzki_status.checks (
 service_id uuid references rifzki_status.services(id), cycle_at timestamptz not null,
 checked_at timestamptz not null, run_id text not null references rifzki_status.runs(id),
 result text not null check(result in ('operational','degraded','outage','unknown')),
 http_status integer, response_ms real, reason text not null default '', planned boolean not null default false,
 primary key(service_id,cycle_at)
);
create index if not exists status_checks_time on rifzki_status.checks(checked_at);
create index if not exists status_checks_run on rifzki_status.checks(run_id);
create table if not exists rifzki_status.daily (
 service_id uuid references rifzki_status.services(id), day date not null,
 healthy integer not null default 0, failed integer not null default 0,
 degraded integer not null default 0, planned integer not null default 0,
 unknown integer not null default 0, response_sum double precision not null default 0,
 response_count integer not null default 0, primary key(service_id,day)
);
create table if not exists rifzki_status.state (
 service_id uuid primary key references rifzki_status.services(id), status text not null default 'unknown',
 failures integer not null default 0, successes integer not null default 0,
 checked_at timestamptz, cycle_at timestamptz, http_status integer, response_ms real, reason text not null default ''
);
create table if not exists rifzki_status.incidents (
 id text primary key default gen_random_uuid()::text, title text not null, description text not null default '',
 phase text not null default 'investigating' check(phase in ('investigating','identified','monitoring','resolved')),
 impact text not null default 'minor' check(impact in ('informational','minor','major','critical')),
 service_ids uuid[] not null default '{}', source text not null default 'manual',
 auto_service_id uuid references rifzki_status.services(id), started_at timestamptz not null default now(),
 resolved_at timestamptz, root_cause text not null default '', version integer not null default 1,
 updated_at timestamptz not null default now(), created_by text not null default 'monitor'
);
create index if not exists status_incidents_time on rifzki_status.incidents(started_at desc,id);
create unique index if not exists status_one_open_auto_incident on rifzki_status.incidents(auto_service_id) where source='automatic' and phase<>'resolved';
create table if not exists rifzki_status.updates (
 id uuid primary key default gen_random_uuid(), incident_id text not null references rifzki_status.incidents(id),
 phase text not null, message text not null, created_at timestamptz not null default now(), author text not null
);
create index if not exists status_updates_incident on rifzki_status.updates(incident_id,created_at);
create table if not exists rifzki_status.maintenance (
 id uuid primary key default gen_random_uuid(), title text not null, description text not null default '',
 service_ids uuid[] not null, starts_at timestamptz not null, ends_at timestamptz not null,
 cancelled boolean not null default false, version integer not null default 1,
 created_by text not null, updated_at timestamptz not null default now(), check(ends_at>starts_at)
);
create index if not exists status_maintenance_window on rifzki_status.maintenance(starts_at,ends_at);
create table if not exists rifzki_status.audit (
 id bigint generated always as identity primary key, actor text not null, action text not null,
 entity text not null, entity_id text not null, detail jsonb not null default '{}', created_at timestamptz not null default now()
);
create index if not exists status_audit_time on rifzki_status.audit(created_at desc);
-- Private schema, server-only grants. No browser Supabase role can query it.
do $$ declare t record; begin
 for t in select tablename from pg_tables where schemaname='rifzki_status' loop
  execute format('alter table rifzki_status.%I enable row level security',t.tablename);
  execute format('grant select,insert,update,delete on rifzki_status.%I to rifzki_identity_app',t.tablename);
  if not exists(select 1 from pg_policies where schemaname='rifzki_status' and tablename=t.tablename and policyname='status_backend') then
   execute format('create policy status_backend on rifzki_status.%I to rifzki_identity_app using (true) with check (true)',t.tablename);
  end if;
 end loop;
end $$;
grant usage on all sequences in schema rifzki_status to rifzki_identity_app;
revoke all on all tables in schema rifzki_status from public,anon,authenticated;

-- Additive extensions; existing deployments apply the versioned migrations.
alter table rifzki_status.services add column if not exists deleted_at timestamptz;
alter table rifzki_status.services add column if not exists translations jsonb not null default '{}' check (jsonb_typeof(translations)='object');
alter table rifzki_status.incidents add column if not exists translations jsonb not null default '{}' check (jsonb_typeof(translations)='object');
alter table rifzki_status.updates add column if not exists translations jsonb not null default '{}' check (jsonb_typeof(translations)='object');
alter table rifzki_status.maintenance add column if not exists translations jsonb not null default '{}' check (jsonb_typeof(translations)='object');
