create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create table public.payday_push_config (id boolean primary key default true check(id), public_key text not null, private_key text not null, cron_token text not null);
create table public.payday_push_devices (
 token_hash text primary key check(length(token_hash)=64),
 subscription jsonb not null,
 endpoint text not null unique,
 dates jsonb not null default '[]',
 language text not null default 'pl' check(language in ('pl','en')),
 timezone text not null default 'Europe/London',
 enabled boolean not null default true,
 sent_dates jsonb not null default '[]',
 lease_until timestamptz,
 last_test timestamptz,
 updated_at timestamptz not null default now()
);
alter table public.payday_push_config enable row level security;
alter table public.payday_push_devices enable row level security;
revoke all on public.payday_push_config, public.payday_push_devices from public, anon, authenticated;
grant all on public.payday_push_config, public.payday_push_devices to service_role;
create function public.payday_claim_due() returns setof public.payday_push_devices
language sql security invoker set search_path = '' as $$
 update public.payday_push_devices d set lease_until=now()+interval '10 minutes'
 where token_hash in (
 select token_hash from public.payday_push_devices p
 where enabled and (lease_until is null or lease_until<now())
 and exists(select 1 from jsonb_array_elements_text(p.dates) v(day)
 where v.day=(now() at time zone p.timezone)::date::text
 and (now() at time zone p.timezone)::time>='09:00'::time
 and not p.sent_dates ? v.day)
 order by updated_at limit 20 for update skip locked
 ) returning d.*;
$$;
revoke all on function public.payday_claim_due() from public, anon, authenticated;
grant execute on function public.payday_claim_due() to service_role;
