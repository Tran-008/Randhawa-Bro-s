-- Run once in Supabase: SQL Editor → paste → Run. Start from a fresh project.

create table companies (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  business_id   text not null,
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'suspended')),
  owner_email   text not null,
  invoice_count integer not null default 0,
  created_at    timestamptz not null default now(),
  data          jsonb not null default '{}'::jsonb
);

create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  company_id  uuid not null references companies(id) on delete cascade,
  name        text not null default '',
  must_change boolean not null default false,
  created_at  timestamptz not null default now()
);

create table admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor      text not null,
  company_id uuid,
  action     text not null,
  detail     text not null default ''
);
create index audit_log_at on audit_log (at desc);

-- Lock every table. Only the server (service role key) can read or write them; browsers cannot.
alter table companies  enable row level security;
alter table profiles   enable row level security;
alter table admins     enable row level security;
alter table audit_log  enable row level security;

-- After you create your super admin user in Supabase (Authentication → Users → Add user),
-- make that user an administrator by running this, with your admin email:
--   insert into admins (user_id) select id from auth.users where email = 'you@example.com';

grant usage on schema public to service_role;
grant select on public.admins to service_role;
grant select, insert, update, delete on public.companies to service_role;
grant select, insert, update on public.profiles to service_role;
grant select, insert on public.audit_log to service_role;
