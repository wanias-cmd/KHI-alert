-- KHI Alert database v2. Supabase > SQL Editor > paste ALL > Run.
-- WARNING: this deletes the old KHI Alert tables first (fine while you only have test data).

drop view if exists public.alerts_live;
drop function if exists public.confirm_alert(uuid);
drop function if exists public.fix_alert(uuid);
drop function if exists public.flag_alert(uuid);
drop table if exists public.water_logs, public.votes, public.flags, public.water_events,
                     public.alerts, public.alert_types, public.profiles, public.app_settings cascade;

create extension if not exists postgis with schema extensions;

-- ---------- tables ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null default 'Neighbour',
  points int not null default 0,
  created_at timestamptz not null default now()
);

create table public.alert_types (
  id serial primary key,
  slug text unique not null,
  label_en text not null,
  lifespan_hours numeric not null
);

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  type_id int not null references public.alert_types(id),
  reporter_id uuid references public.profiles(id) on delete set null,  -- null = seeded demo alert
  location geography(Point, 4326) not null,
  gali text not null check (char_length(gali) between 1 and 40),
  note text check (char_length(note) <= 100),
  photo_path text,
  base_strength numeric not null default 1.0,
  last_confirmed_at timestamptz not null default now(),
  status text not null default 'active' check (status in ('active','fixed','expired')),
  created_at timestamptz not null default now()
);
create index alerts_location_idx on public.alerts using gist (location);

create table public.votes (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid not null references public.alerts(id) on delete cascade,
  voter_id uuid not null references public.profiles(id) on delete cascade,
  vote_type text not null check (vote_type in ('still_there','fixed')),
  voter_location geography(Point, 4326) not null,
  created_at timestamptz not null default now()
);
create index votes_lookup_idx on public.votes (alert_id, voter_id, created_at desc);

create table public.flags (
  alert_id uuid references public.alerts(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (alert_id, user_id)
);

create table public.water_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  location geography(Point, 4326) not null,
  event text not null check (event in ('started','stopped')),
  created_at timestamptz not null default now()
);

create table public.app_settings (key text primary key, value numeric not null);
insert into public.app_settings values ('confirm_radius_m', 100);  -- raise it for demos from home

insert into public.alert_types (slug, label_en, lifespan_hours) values
 ('flood','Flooded lane',4), ('gutter','Gutter overflow',36), ('manhole','Missing manhole cover',168),
 ('garbage','Garbage heap',72), ('road','Dug-up or broken road',168), ('power','Power cut',4),
 ('light','Streetlight out',168), ('wire','Live wire',48), ('block','Blocked lane',6);

-- ---------- profile created automatically (also for anonymous sign-ins) ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin insert into profiles (id) values (new.id) on conflict do nothing; return new; end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- fading: freshness halves every "lifespan" without confirmation ----------
create view public.alerts_live as
select a.id, t.slug, t.label_en,
       st_y(a.location::geometry) as lat, st_x(a.location::geometry) as lng,
       a.gali, a.note, a.photo_path, a.created_at, a.last_confirmed_at,
       1 + (select count(*) from votes v where v.alert_id = a.id and v.vote_type = 'still_there') as confirms,
       (a.base_strength * power(0.5, (extract(epoch from (now() - a.last_confirmed_at)) / 3600.0) / t.lifespan_hours))::float8 as freshness
from alerts a join alert_types t on t.id = a.type_id
where a.status = 'active';
grant select on public.alerts_live to anon, authenticated;

-- ---------- report with trust rules ----------
create or replace function public.report_alert(p_slug text, p_lng float8, p_lat float8, p_gali text, p_note text, p_photo text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v_type int; v_pt geography := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
begin
  if auth.uid() is null then raise exception 'Please wait a moment and try again (signing in)'; end if;
  select id into v_type from alert_types where slug = p_slug;
  if v_type is null then raise exception 'Unknown problem type'; end if;
  if p_lat not between 24.4 and 25.5 or p_lng not between 66.5 and 67.6 then raise exception 'That spot is outside Karachi'; end if;
  if (select count(*) from alerts where reporter_id = auth.uid() and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Report limit reached. Please try again in a while'; end if;
  if exists (select 1 from alerts where type_id = v_type and status = 'active' and st_dwithin(location, v_pt, 25)
             and last_confirmed_at > now() - interval '6 hours') then
    raise exception 'A similar alert is already here. Please confirm it instead'; end if;
  insert into alerts (type_id, reporter_id, location, gali, note, photo_path)
  values (v_type, auth.uid(), v_pt, left(p_gali, 40), left(nullif(p_note, ''), 100), p_photo) returning id into v_id;
  return v_id;
end $$;

-- ---------- confirm / fixed with proximity + two-person rule ----------
create or replace function public.cast_vote(p_alert uuid, p_type text, p_lng float8, p_lat float8)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_alert alerts%rowtype; v_pt geography := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
        v_radius numeric := (select value from app_settings where key = 'confirm_radius_m');
begin
  if auth.uid() is null then raise exception 'Please wait a moment and try again (signing in)'; end if;
  if p_type not in ('still_there','fixed') then raise exception 'Invalid vote'; end if;
  select * into v_alert from alerts where id = p_alert and status = 'active';
  if not found then raise exception 'This alert is no longer active'; end if;
  if st_distance(v_alert.location, v_pt) > v_radius then
    raise exception 'You need to be within % m of this alert to confirm it', v_radius::int; end if;
  if exists (select 1 from votes where alert_id = p_alert and voter_id = auth.uid() and created_at > now() - interval '1 hour') then
    raise exception 'You already voted on this alert recently'; end if;
  insert into votes (alert_id, voter_id, vote_type, voter_location) values (p_alert, auth.uid(), p_type, v_pt);
  if p_type = 'still_there' then
    update alerts set last_confirmed_at = now(), base_strength = 1.0 where id = p_alert;
    if v_alert.reporter_id is not null and v_alert.reporter_id <> auth.uid() then
      update profiles set points = points + 2 where id = v_alert.reporter_id;
      update profiles set points = points + 1 where id = auth.uid();
    end if;
  else
    if (select count(distinct voter_id) from votes where alert_id = p_alert and vote_type = 'fixed' and created_at > now() - interval '24 hours') >= 2 then
      update alerts set status = 'fixed' where id = p_alert;
      update profiles set points = points + 1 where id = auth.uid();
    end if;
  end if;
end $$;

-- ---------- abuse flag: 3 different people hide an alert ----------
create or replace function public.flag_alert(p_alert uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please wait a moment and try again (signing in)'; end if;
  insert into flags (alert_id, user_id) values (p_alert, auth.uid()) on conflict do nothing;
  if (select count(*) from flags where alert_id = p_alert) >= 3 then update alerts set status = 'expired' where id = p_alert; end if;
end $$;

-- ---------- Paani Aaya ----------
create or replace function public.report_water(p_event text, p_lng float8, p_lat float8) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then raise exception 'Please wait a moment and try again (signing in)'; end if;
  if p_event not in ('started','stopped') then raise exception 'Invalid event'; end if;
  if (select count(*) from water_events where user_id = auth.uid() and created_at > now() - interval '1 day') >= 6 then
    raise exception 'Water tap limit reached for today'; end if;
  insert into water_events (user_id, location, event) values (auth.uid(), st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, p_event);
  update profiles set points = points + 1 where id = auth.uid();
end $$;

create or replace function public.water_usual(p_lng float8, p_lat float8) returns table (median_minutes int, n int)
language sql stable security definer set search_path = public, extensions as $$
  select round(percentile_cont(0.5) within group (order by
           extract(hour from created_at at time zone 'Asia/Karachi') * 60 + extract(minute from created_at at time zone 'Asia/Karachi')))::int,
         count(*)::int
  from water_events
  where event = 'started' and created_at > now() - interval '14 days'
    and st_dwithin(location, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, 150)
$$;

grant execute on function public.report_alert(text,float8,float8,text,text,text), public.cast_vote(uuid,text,float8,float8),
  public.flag_alert(uuid), public.report_water(text,float8,float8), public.water_usual(float8,float8) to authenticated;

-- ---------- lock tables: the app can only use the functions above ----------
alter table public.profiles enable row level security;
alter table public.alert_types enable row level security;
alter table public.alerts enable row level security;
alter table public.votes enable row level security;
alter table public.flags enable row level security;
alter table public.water_events enable row level security;
alter table public.app_settings enable row level security;
create policy "read types" on public.alert_types for select using (true);
create policy "read own profile" on public.profiles for select using (id = auth.uid());

-- ---------- photos ----------
insert into storage.buckets (id, name, public) values ('alert-photos', 'alert-photos', true) on conflict do nothing;
create policy "upload own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'alert-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- live updates ----------
alter publication supabase_realtime add table public.alerts;
