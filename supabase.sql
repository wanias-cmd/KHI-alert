-- KHI Alert database. Paste this whole file into Supabase > SQL Editor > Run.

create extension if not exists pgcrypto;

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('gutter','manhole','garbage','road','power','light','wire','block')),
  lat double precision not null check (lat between 24.4 and 25.5),
  lng double precision not null check (lng between 66.5 and 67.6),
  gali text not null check (char_length(gali) between 1 and 40),
  note text check (char_length(note) <= 100),
  device text,                       -- random id for rate limiting; never shown to others
  created_at timestamptz not null default now(),
  last_confirmed timestamptz not null default now(),
  confirms int not null default 1,
  flags int not null default 0,
  fixed boolean not null default false
);

create table public.water_logs (
  id uuid primary key default gen_random_uuid(),
  gali text not null check (char_length(gali) between 1 and 40),
  arrived boolean not null,
  device text,
  created_at timestamptz not null default now()
);

alter table public.alerts enable row level security;
alter table public.water_logs enable row level security;

-- Anyone can read and add. Nobody can edit rows directly.
create policy "read alerts" on public.alerts for select using (true);
create policy "add alerts" on public.alerts for insert with check (confirms = 1 and flags = 0 and fixed = false);
create policy "read water" on public.water_logs for select using (true);
create policy "add water" on public.water_logs for insert with check (true);

-- Changes go through these small functions only.
create function public.confirm_alert(p_id uuid) returns void
language sql security definer set search_path = public as
$$ update alerts set confirms = confirms + 1, last_confirmed = now() where id = p_id and not fixed $$;

create function public.fix_alert(p_id uuid) returns void
language sql security definer set search_path = public as
$$ update alerts set fixed = true where id = p_id $$;

create function public.flag_alert(p_id uuid) returns void
language sql security definer set search_path = public as
$$ update alerts set flags = flags + 1 where id = p_id $$;

grant execute on function public.confirm_alert(uuid), public.fix_alert(uuid), public.flag_alert(uuid) to anon;

-- Turn on live updates.
alter publication supabase_realtime add table public.alerts, public.water_logs;
