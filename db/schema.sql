-- =====================================================================
-- Nexora Platform Database  (PostgreSQL 14+ / Supabase)
-- Multi-tenant: every business / charity / hospital = one "organization".
-- Isolation is enforced by Row Level Security (RLS), not by app code.
-- Run once in: Supabase -> SQL Editor -> New query -> paste -> Run.
-- Safe to re-run (idempotent).
-- =====================================================================

-- ---------- Types ----------------------------------------------------
do $$ begin
  -- order matters: viewer < staff < admin < owner  (enum comparison)
  create type public.org_role as enum ('viewer', 'staff', 'admin', 'owner');
exception when duplicate_object then null; end $$;

-- ---------- Tables ---------------------------------------------------
create table if not exists public.organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 80),
  type        text not null default 'custom'
              check (type in ('hotel','hospital','charity','store','school','custom')),
  config      jsonb not null default '{}'::jsonb,   -- Platform Studio config (modules, color, icon)
  is_public   boolean not null default false,       -- true = public transparency summary is allowed
  created_by  uuid not null default auth.uid(),
  created_at  timestamptz not null default now()
);

create table if not exists public.memberships (
  org_id      uuid not null references public.organizations(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        public.org_role not null default 'staff',
  created_at  timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index if not exists memberships_user_idx on public.memberships (user_id);

-- One generic table for ALL modules (bookings, donations, inventory, ...).
-- "data" holds {"r":[...]} exactly as the Platform Runtime stores a row.
create table if not exists public.records (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  module      text not null check (module ~ '^[a-z_]{2,30}$'),
  data        jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 8192),
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz                            -- soft delete (recoverable)
);
create index if not exists records_org_module_idx on public.records (org_id, module, created_at desc) where deleted_at is null;
create index if not exists records_data_gin on public.records using gin (data jsonb_path_ops);

create table if not exists public.audit_log (
  id          bigint generated always as identity primary key,
  org_id      uuid not null,
  user_id     uuid,
  action      text not null,                          -- insert | update | soft_delete | restore | delete
  module      text,
  record_id   uuid,
  at          timestamptz not null default now(),
  before_data jsonb,
  after_data  jsonb
);
create index if not exists audit_org_at_idx on public.audit_log (org_id, at desc);

-- Form submissions from the website (contact / register / newsletter).
-- Written ONLY by the server (service role) via /api/contact. No client access.
create table if not exists public.leads (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind in ('contact','register','newsletter')),
  name        text, email text not null, phone text, topic text, intent text, message text,
  created_at  timestamptz not null default now(),
  handled     boolean not null default false
);
create index if not exists leads_created_idx on public.leads (created_at desc);

-- ---------- Helper functions ----------------------------------------
-- Does the current user have at least role _min in organization _org?
create or replace function public.has_role(_org uuid, _min public.org_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = _org and m.user_id = auth.uid() and m.role >= _min
  );
$$;

-- ---------- Triggers -------------------------------------------------
-- 1) Creator of an organization becomes its owner automatically.
create or replace function public.org_add_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.memberships (org_id, user_id, role) values (new.id, new.created_by, 'owner')
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists trg_org_add_owner on public.organizations;
create trigger trg_org_add_owner after insert on public.organizations
  for each row execute function public.org_add_owner();

-- 2) Records: org_id is immutable, updated_at maintained.
create or replace function public.records_guard() returns trigger
language plpgsql as $$
begin
  if new.org_id <> old.org_id then raise exception 'org_id is immutable'; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists trg_records_guard on public.records;
create trigger trg_records_guard before update on public.records
  for each row execute function public.records_guard();

-- 3) Audit trail for every change to records.
create or replace function public.records_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_log (org_id, user_id, action, module, record_id, after_data)
    values (new.org_id, auth.uid(), 'insert', new.module, new.id, new.data);
  elsif tg_op = 'UPDATE' then
    insert into public.audit_log (org_id, user_id, action, module, record_id, before_data, after_data)
    values (new.org_id, auth.uid(),
      case when old.deleted_at is null and new.deleted_at is not null then 'soft_delete'
           when old.deleted_at is not null and new.deleted_at is null then 'restore'
           else 'update' end,
      new.module, new.id, old.data, new.data);
  else
    insert into public.audit_log (org_id, user_id, action, module, record_id, before_data)
    values (old.org_id, auth.uid(), 'delete', old.module, old.id, old.data);
  end if;
  return null;
end $$;
drop trigger if exists trg_records_audit on public.records;
create trigger trg_records_audit after insert or update or delete on public.records
  for each row execute function public.records_audit();

-- ---------- Row Level Security --------------------------------------
alter table public.organizations enable row level security;
alter table public.memberships   enable row level security;
alter table public.records       enable row level security;
alter table public.audit_log     enable row level security;
alter table public.leads         enable row level security;   -- no policies = no client access

-- organizations
drop policy if exists org_select on public.organizations;
create policy org_select on public.organizations for select to authenticated
  using (created_by = auth.uid() or public.has_role(id, 'viewer'));   -- creator clause: INSERT ... RETURNING must see its own row
drop policy if exists org_insert on public.organizations;
create policy org_insert on public.organizations for insert to authenticated
  with check (created_by = auth.uid());
drop policy if exists org_update on public.organizations;
create policy org_update on public.organizations for update to authenticated
  using (public.has_role(id, 'admin')) with check (public.has_role(id, 'admin'));
drop policy if exists org_delete on public.organizations;
create policy org_delete on public.organizations for delete to authenticated
  using (public.has_role(id, 'owner'));

-- memberships: members see the team; owners manage everyone, admins manage staff/viewers
drop policy if exists mem_select on public.memberships;
create policy mem_select on public.memberships for select to authenticated
  using (public.has_role(org_id, 'viewer'));
drop policy if exists mem_insert on public.memberships;
create policy mem_insert on public.memberships for insert to authenticated
  with check (public.has_role(org_id, 'owner')
              or (public.has_role(org_id, 'admin') and role in ('staff','viewer')));
drop policy if exists mem_update on public.memberships;
create policy mem_update on public.memberships for update to authenticated
  using (public.has_role(org_id, 'owner')
         or (public.has_role(org_id, 'admin') and role in ('staff','viewer')))
  with check (public.has_role(org_id, 'owner')
         or (public.has_role(org_id, 'admin') and role in ('staff','viewer')));
drop policy if exists mem_delete on public.memberships;
create policy mem_delete on public.memberships for delete to authenticated
  using (public.has_role(org_id, 'owner')
         or (public.has_role(org_id, 'admin') and role in ('staff','viewer'))
         or user_id = auth.uid() and role <> 'owner');       -- members may leave

-- records: viewer reads, staff writes (incl. soft delete), admin hard-deletes
drop policy if exists rec_select on public.records;
create policy rec_select on public.records for select to authenticated
  using (public.has_role(org_id, 'viewer')
         and (deleted_at is null or public.has_role(org_id, 'admin')));   -- admins can also see/restore deleted rows
drop policy if exists rec_insert on public.records;
create policy rec_insert on public.records for insert to authenticated
  with check (public.has_role(org_id, 'staff') and created_by = auth.uid());
drop policy if exists rec_update on public.records;
create policy rec_update on public.records for update to authenticated
  using (public.has_role(org_id, 'staff')) with check (public.has_role(org_id, 'staff'));
drop policy if exists rec_delete on public.records;
create policy rec_delete on public.records for delete to authenticated
  using (public.has_role(org_id, 'admin'));

-- audit log: admins read it; nobody writes directly (triggers only)
drop policy if exists audit_select on public.audit_log;
create policy audit_select on public.audit_log for select to authenticated
  using (public.has_role(org_id, 'admin'));

-- ---------- Grants ---------------------------------------------------
revoke all on public.organizations, public.memberships, public.records, public.audit_log, public.leads from anon;
revoke all on public.leads, public.audit_log from authenticated;
grant select, insert, update, delete on public.organizations, public.memberships, public.records to authenticated;
grant select on public.audit_log to authenticated;
grant all on public.leads to service_role;

-- ---------- Public transparency (charities) --------------------------
-- Aggregates only, never rows. Works only if the org owner set is_public = true.
-- Row layout (see platform-runtime.js): donations r[1]=amount, expenses r[1]=amount,
-- volunteers r[2]=hours.
create or replace function public.public_org_summary(_org uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare o public.organizations; res jsonb;
begin
  select * into o from public.organizations where id = _org and is_public;
  if not found then return null; end if;
  select jsonb_build_object(
    'name', o.name, 'type', o.type,
    'donations_total',    coalesce((select sum(case when (data->'r'->>1) ~ '^[0-9]+(\.[0-9]+)?$' then (data->'r'->>1)::numeric end)
                                    from records where org_id=_org and module='donations' and deleted_at is null), 0),
    'donations_count',    (select count(*) from records where org_id=_org and module='donations' and deleted_at is null),
    'expenses_total',     coalesce((select sum(case when (data->'r'->>1) ~ '^[0-9]+(\.[0-9]+)?$' then (data->'r'->>1)::numeric end)
                                    from records where org_id=_org and module='expenses' and deleted_at is null), 0),
    'beneficiaries_count',(select count(*) from records where org_id=_org and module='beneficiaries' and deleted_at is null),
    'volunteer_hours',    coalesce((select sum(case when (data->'r'->>2) ~ '^[0-9]+(\.[0-9]+)?$' then (data->'r'->>2)::numeric end)
                                    from records where org_id=_org and module='volunteers' and deleted_at is null), 0)
  ) into res;
  return res;
end $$;
revoke all on function public.public_org_summary(uuid) from public;
grant execute on function public.public_org_summary(uuid) to anon, authenticated;

-- ---------- Delete / restore (RPC) ----------------------------------
-- Why RPC + SECURITY DEFINER: PostgreSQL also checks the NEW row of an UPDATE against the
-- SELECT policy. A soft-deleted row is invisible to staff, so a plain UPDATE would fail.
-- The role check is done explicitly inside the function instead.
create or replace function public.soft_delete_record(_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o uuid;
begin
  select org_id into o from public.records where id = _id and deleted_at is null;
  if o is null or not public.has_role(o, 'staff') then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.records set deleted_at = now() where id = _id;
end $$;
create or replace function public.restore_record(_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o uuid;
begin
  select org_id into o from public.records where id = _id and deleted_at is not null;
  if o is null or not public.has_role(o, 'admin') then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.records set deleted_at = null where id = _id;
end $$;
revoke all on function public.soft_delete_record(uuid), public.restore_record(uuid) from public, anon;
grant execute on function public.soft_delete_record(uuid), public.restore_record(uuid) to authenticated;
