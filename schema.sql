-- Run once in Neon (Vercel → Storage → Neon → SQL Editor).
create table if not exists companies (
  id          text primary key,
  name        text not null,
  business_id text not null,
  created_at  timestamptz not null default now(),
  data        jsonb not null default '{}'::jsonb
);

create table if not exists users (
  id          text primary key,
  company_id  text not null references companies(id) on delete cascade,
  login_id    text not null unique,
  name        text not null default '',
  role        text not null default 'owner',
  hash        text not null,
  must_change boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists audit_log (
  id         bigserial primary key,
  at         timestamptz not null default now(),
  actor      text not null,
  company_id text,
  action     text not null,
  detail     text not null default ''
);
create index if not exists audit_log_at on audit_log (at desc);
