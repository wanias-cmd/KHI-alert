-- KHI Alert consolidated database schema (for FRESH projects).
-- Merges the final state of supabase.sql and migrations 01 to 08.
-- Safe to run twice (idempotent): uses IF NOT EXISTS, CREATE OR REPLACE,
-- DROP ... IF EXISTS, and ON CONFLICT DO NOTHING.
-- Run in Supabase > SQL Editor > New query > paste ALL > Run.

-- =====================================================================
-- 1. EXTENSIONS
-- =====================================================================
create extension if not exists postgis with schema extensions;

-- =====================================================================
-- 2. TABLES & INDEXES
-- =====================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null default 'Neighbour',
  points int not null default 0,
  created_at timestamptz not null default now(),
  block_name text
);
alter table public.profiles add column if not exists block_name text;

create table if not exists public.alert_types (
  id serial primary key,
  slug text unique not null,
  label_en text not null,
  lifespan_hours numeric not null
);

create table if not exists public.alerts (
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
  created_at timestamptz not null default now(),
  address text
);
alter table public.alerts add column if not exists address text;
create index if not exists alerts_location_idx on public.alerts using gist (location);

create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid not null references public.alerts(id) on delete cascade,
  voter_id uuid not null references public.profiles(id) on delete cascade,
  vote_type text not null check (vote_type in ('still_there','fixed')),
  voter_location geography(Point, 4326) not null,
  created_at timestamptz not null default now()
);
create index if not exists votes_lookup_idx on public.votes (alert_id, voter_id, created_at desc);

create table if not exists public.flags (
  alert_id uuid references public.alerts(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (alert_id, user_id)
);

create table if not exists public.water_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  location geography(Point, 4326) not null,
  event text not null check (event in ('started','stopped')),
  created_at timestamptz not null default now()
);

create table if not exists public.app_settings (
  key text primary key,
  value numeric not null
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid references auth.users(id) on delete set null,
  sender_name text,
  message text not null,
  created_at timestamptz not null default now()
);
create index if not exists contact_messages_sender_created_idx
  on public.contact_messages (sender_id, created_at desc);

insert into public.app_settings (key, value)
values ('confirm_radius_m', 100)  -- raise it for demos from home
on conflict (key) do nothing;

-- =====================================================================
-- 3. ALERT_TYPES COLUMNS & SEED DATA
-- =====================================================================
alter table public.alert_types add column if not exists icon text not null default 'generic';
alter table public.alert_types add column if not exists agency text not null default 'Concerned local authority';
alter table public.alert_types add column if not exists is_builtin boolean not null default false;
alter table public.alert_types add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.alert_types add column if not exists created_at timestamptz not null default now();

create unique index if not exists alert_types_label_lower_idx
  on public.alert_types (lower(label_en));

insert into public.alert_types (slug, label_en, lifespan_hours, icon, agency, is_builtin) values
 ('flood',   'Flooded lane',          4,   'flood',   'KWSC (water and sewerage)',   true),
 ('gutter',  'Gutter overflow',       36,  'gutter',  'KWSC (water and sewerage)',   true),
 ('manhole', 'Missing manhole cover', 168, 'manhole', 'KWSC (water and sewerage)',   true),
 ('garbage', 'Garbage heap',          72,  'garbage', 'SSWMB (solid waste board)',   true),
 ('road',    'Dug-up or broken road', 168, 'road',    'Town / union committee',      true),
 ('power',   'Power cut',             4,   'power',   'K-Electric',                  true),
 ('light',   'Streetlight out',       168, 'light',   'K-Electric / town committee', true),
 ('wire',    'Live wire',             48,  'wire',    'K-Electric',                  true),
 ('block',   'Blocked lane',          6,   'block',   'Town / union committee',      true)
on conflict (slug) do nothing;

update public.alert_types set icon = 'flood',   agency = 'KWSC (water and sewerage)',   is_builtin = true where slug = 'flood';
update public.alert_types set icon = 'gutter',  agency = 'KWSC (water and sewerage)',   is_builtin = true where slug = 'gutter';
update public.alert_types set icon = 'manhole', agency = 'KWSC (water and sewerage)',   is_builtin = true where slug = 'manhole';
update public.alert_types set icon = 'garbage', agency = 'SSWMB (solid waste board)',   is_builtin = true where slug = 'garbage';
update public.alert_types set icon = 'road',    agency = 'Town / union committee',      is_builtin = true where slug = 'road';
update public.alert_types set icon = 'power',   agency = 'K-Electric',                  is_builtin = true where slug = 'power';
update public.alert_types set icon = 'light',   agency = 'K-Electric / town committee', is_builtin = true where slug = 'light';
update public.alert_types set icon = 'wire',    agency = 'K-Electric',                  is_builtin = true where slug = 'wire';
update public.alert_types set icon = 'block',   agency = 'Town / union committee',      is_builtin = true where slug = 'block';

-- =====================================================================
-- 4. PROFILES TRIGGER & BACKFILL
-- =====================================================================
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', 'Neighbour'));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

insert into public.profiles (id, display_name)
select id, coalesce(raw_user_meta_data->>'name', 'Neighbour')
from auth.users
where id not in (select id from public.profiles)
on conflict (id) do nothing;

-- =====================================================================
-- 5. FUNCTIONS (drop old overloads first, final versions only)
-- =====================================================================
drop function if exists public.confirm_alert(uuid);
drop function if exists public.fix_alert(uuid);
drop function if exists public.report_alert(text, float8, float8, text, text, text);

-- 5a. Report an alert with trust rules, photo path validation, and optional address
create or replace function public.report_alert(
  p_slug text,
  p_lng float8,
  p_lat float8,
  p_gali text,
  p_note text,
  p_photo text,
  p_address text
)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare
  v_id uuid;
  v_type int;
  v_pt geography := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
  v_photo text := nullif(btrim(coalesce(p_photo, '')), '');
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;

  if v_photo is not null then
    if char_length(v_photo) > 120
       or left(v_photo, char_length(auth.uid()::text) + 1) <> auth.uid()::text || '/'
       or right(v_photo, 4) <> '.jpg'
       or v_photo !~ '^[A-Za-z0-9._/-]+$'
       or position('..' in v_photo) > 0 then
      raise exception 'Invalid photo path';
    end if;
  end if;

  select id into v_type from alert_types where slug = p_slug;
  if v_type is null then raise exception 'Unknown problem type'; end if;
  if p_lat not between 24.4 and 25.5 or p_lng not between 66.5 and 67.6 then raise exception 'That spot is outside Karachi'; end if;
  if (select count(*) from alerts where reporter_id = auth.uid() and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Report limit reached. Please try again in a while'; end if;
  if exists (select 1 from alerts where type_id = v_type and status = 'active' and st_dwithin(location, v_pt, 25)
             and last_confirmed_at > now() - interval '6 hours') then
    raise exception 'A similar alert is already here. Please confirm it instead'; end if;
  insert into alerts (type_id, reporter_id, location, gali, note, photo_path, address)
  values (
    v_type,
    auth.uid(),
    v_pt,
    left(p_gali, 40),
    left(nullif(p_note, ''), 100),
    v_photo,
    left(nullif(btrim(p_address), ''), 200)
  ) returning id into v_id;
  return v_id;
end $$;

-- 5b. Confirm / mark Fixed with proximity, no self-confirm, and two-person close rule
create or replace function public.cast_vote(p_alert uuid, p_type text, p_lng float8, p_lat float8)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_alert alerts%rowtype; v_pt geography := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
        v_radius numeric := (select value from app_settings where key = 'confirm_radius_m');
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  if p_type not in ('still_there','fixed') then raise exception 'Invalid vote'; end if;
  select * into v_alert from alerts where id = p_alert and status = 'active';
  if not found then raise exception 'This alert is no longer active'; end if;
  if p_type = 'still_there' and v_alert.reporter_id = auth.uid() then
    raise exception 'You cannot confirm your own alert'; end if;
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

-- 5c. Abuse flag: 3 different people hide an alert
create or replace function public.flag_alert(p_alert uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  insert into flags (alert_id, user_id) values (p_alert, auth.uid()) on conflict do nothing;
  if (select count(*) from flags where alert_id = p_alert) >= 3 then update alerts set status = 'expired' where id = p_alert; end if;
end $$;

-- 5d. Paani Aaya: log water arrival/stop (Karachi bounds, max 6/day, +1 pt)
create or replace function public.report_water(p_event text, p_lng float8, p_lat float8) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  if p_event not in ('started','stopped') then raise exception 'Invalid event'; end if;
  if p_lat not between 24.4 and 25.5 or p_lng not between 66.5 and 67.6 then raise exception 'That spot is outside Karachi'; end if;
  if (select count(*) from water_events where user_id = auth.uid() and created_at > now() - interval '1 day') >= 6 then
    raise exception 'Water tap limit reached for today'; end if;
  insert into water_events (user_id, location, event) values (auth.uid(), st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, p_event);
  update profiles set points = points + 1 where id = auth.uid();
end $$;

-- 5e. Usual water arrival time within 150 m (open to everyone)
create or replace function public.water_usual(p_lng float8, p_lat float8) returns table (median_minutes int, n int)
language sql stable security definer set search_path = public, extensions as $$
  select round(percentile_cont(0.5) within group (order by
           extract(hour from created_at at time zone 'Asia/Karachi') * 60 + extract(minute from created_at at time zone 'Asia/Karachi')))::int,
         count(*)::int
  from water_events
  where event = 'started' and created_at > now() - interval '14 days'
    and st_dwithin(location, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, 150)
$$;

-- 5f. Add a custom problem type (max 3 per user per 24 hours)
create or replace function public.add_alert_type(p_label text, p_icon text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_label text := regexp_replace(btrim(coalesce(p_label, '')), '\s+', ' ', 'g');
  v_slug  text;
  v_icon  text := btrim(coalesce(p_icon, ''));
  v_exist text;
  v_allowed text[] := array['flood','gutter','manhole','garbage','road','power','light','wire','block'];
begin
  if auth.uid() is null then
    raise exception 'Please log in first';
  end if;

  if char_length(v_label) < 3 or char_length(v_label) > 30 then
    raise exception 'Problem name must be 3 to 30 characters';
  end if;

  if v_label !~ '^[A-Za-z0-9 -]+$' then
    raise exception 'Use only letters, numbers, spaces and hyphens';
  end if;

  if not (v_icon = any(v_allowed)) then
    raise exception 'Please choose one of the built-in icons';
  end if;

  v_slug := btrim(lower(regexp_replace(v_label, '[ -]+', '_', 'g')), '_');
  if v_slug = '' then
    raise exception 'Please enter a valid problem name';
  end if;

  select slug into v_exist
  from public.alert_types
  where slug = v_slug or lower(label_en) = lower(v_label)
  limit 1;
  if v_exist is not null then
    return v_exist;
  end if;

  if (select count(*) from public.alert_types
      where created_by = auth.uid() and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'Daily limit reached: you can add up to 3 new problem types in 24 hours';
  end if;

  begin
    insert into public.alert_types (slug, label_en, icon, lifespan_hours, agency, is_builtin, created_by)
    values (v_slug, v_label, v_icon, 24, 'Concerned local authority', false, auth.uid());
    return v_slug;
  exception when unique_violation then
    select slug into v_exist
    from public.alert_types
    where slug = v_slug or lower(label_en) = lower(v_label)
    limit 1;
    return v_exist;
  end;
end $$;

-- 5g. Current user's participation stats, weekly quest, and badges
create or replace function public.get_my_stats()
returns json
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_points int;
  v_since timestamptz;
  v_reports_total int;
  v_reports_active int;
  v_light_reports int;
  v_confirmations_given int;
  v_fixes_closed int;
  v_water_taps int;
  v_weekly_quest int;
begin
  if v_uid is null then
    raise exception 'Please log in first';
  end if;

  select
    coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(u.raw_user_meta_data->>'name'), ''), 'Neighbour'),
    coalesce(p.points, 0),
    coalesce(p.created_at, u.created_at)
  into v_name, v_points, v_since
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = v_uid;

  select
    count(*)::int,
    count(*) filter (where a.status = 'active')::int,
    count(*) filter (where t.slug = 'light')::int
  into v_reports_total, v_reports_active, v_light_reports
  from public.alerts a
  join public.alert_types t on t.id = a.type_id
  where a.reporter_id = v_uid;

  select count(distinct v.alert_id)::int
  into v_confirmations_given
  from public.votes v
  where v.voter_id = v_uid
    and v.vote_type = 'still_there';

  select least(3, count(distinct v.alert_id))::int
  into v_weekly_quest
  from public.votes v
  join public.alerts a on a.id = v.alert_id
  where v.voter_id = v_uid
    and v.vote_type = 'still_there'
    and v.created_at > now() - interval '7 days'
    and a.reporter_id is distinct from v_uid;

  select count(distinct v.alert_id)::int
  into v_fixes_closed
  from public.votes v
  join public.alerts a on a.id = v.alert_id
  where v.voter_id = v_uid
    and v.vote_type = 'fixed'
    and a.status = 'fixed';

  select count(*)::int
  into v_water_taps
  from public.water_events
  where user_id = v_uid;

  return json_build_object(
    'display_name', v_name,
    'points', v_points,
    'member_since', v_since,
    'reports_total', v_reports_total,
    'reports_active', v_reports_active,
    'light_reports', v_light_reports,
    'confirmations_given', v_confirmations_given,
    'fixes_closed', v_fixes_closed,
    'water_taps', v_water_taps,
    'weekly_quest', v_weekly_quest,
    'badges', json_build_array(
      json_build_object(
        'key', 'paani_watcher',
        'label', 'Paani Watcher',
        'icon', 'flood',
        'earned', v_water_taps >= 3,
        'progress', least(v_water_taps, 3),
        'target', 3,
        'hint', 'Log 3 water taps'
      ),
      json_build_object(
        'key', 'khadda_spotter',
        'label', 'Khadda Spotter',
        'icon', 'manhole',
        'earned', v_reports_total >= 3,
        'progress', least(v_reports_total, 3),
        'target', 3,
        'hint', 'Report 3 problems'
      ),
      json_build_object(
        'key', 'night_light_guardian',
        'label', 'Night Light Guardian',
        'icon', 'light',
        'earned', v_light_reports >= 1,
        'progress', least(v_light_reports, 1),
        'target', 1,
        'hint', 'Report 1 streetlight out'
      )
    )
  );
end $$;

-- 5h. Save or clear current user's block name
create or replace function public.set_my_block(p_name text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if v_uid is null then
    raise exception 'Please log in first';
  end if;

  if v_name = '' then
    update public.profiles set block_name = null where id = v_uid;
    return null;
  end if;

  if char_length(v_name) < 3 or char_length(v_name) > 30 then
    raise exception 'Block name must be 3 to 30 characters';
  end if;

  if v_name !~ '^[A-Za-z0-9 -]+$' then
    raise exception 'Use only letters, numbers, spaces and hyphens';
  end if;

  update public.profiles set block_name = v_name where id = v_uid;
  return v_name;
end $$;

-- 5i. Public block leaderboard (top 10 blocks with at least 2 members)
create or replace function public.get_block_leaderboard()
returns table (block_name text, total_points bigint, member_count int)
language sql stable security definer set search_path = public as $$
  select min(btrim(p.block_name)) as block_name,
         sum(p.points)::bigint as total_points,
         count(*)::int as member_count
  from public.profiles p
  where p.block_name is not null and btrim(p.block_name) <> ''
  group by lower(btrim(p.block_name))
  having count(*) >= 2
  order by total_points desc, member_count desc
  limit 10
$$;

-- 5j. Read the current user's own block name (authenticated only)
create or replace function public.get_my_block()
returns text
language sql stable security definer set search_path = public as $$
  select block_name from public.profiles where id = auth.uid();
$$;

-- 5j. Send a contact message to the app team (authenticated only)
create or replace function public.send_contact_message(p_message text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_msg text;
begin
  if v_uid is null then
    raise exception 'Please log in first';
  end if;

  v_msg := btrim(regexp_replace(coalesce(p_message, ''), '\s+', ' ', 'g'));

  if v_msg ~ E'[\\x00-\\x1F\\x7F]' then
    raise exception 'Message contains invalid characters';
  end if;

  if char_length(v_msg) < 2 or char_length(v_msg) > 500 then
    raise exception 'Message must be 2 to 500 characters';
  end if;

  if (select count(*) from public.contact_messages
      where sender_id = v_uid and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'Daily message limit reached (max 3 per 24 hours)';
  end if;

  if exists (select 1 from public.contact_messages
             where sender_id = v_uid
               and message = v_msg
               and created_at > now() - interval '1 hour') then
    raise exception 'You already sent that message recently';
  end if;

  select coalesce(nullif(btrim(p.display_name), ''), 'Neighbour')
  into v_name
  from public.profiles p
  where p.id = v_uid;

  if v_name is null then
    v_name := 'Neighbour';
  end if;

  insert into public.contact_messages (sender_id, sender_name, message)
  values (v_uid, v_name, v_msg);
end $$;

-- =====================================================================
-- 6. ALERTS_LIVE VIEW (last, depends on tables & alert_types columns)
-- =====================================================================
create or replace view public.alerts_live as
select a.id, t.slug, t.label_en,
       st_y(a.location::geometry) as lat, st_x(a.location::geometry) as lng,
       a.gali, a.note, a.photo_path, a.created_at, a.last_confirmed_at,
       1 + (select count(*) from votes v where v.alert_id = a.id and v.vote_type = 'still_there') as confirms,
       (a.base_strength * power(0.5, (extract(epoch from (now() - a.last_confirmed_at)) / 3600.0) / t.lifespan_hours))::float8 as freshness,
       a.address,
       p.display_name as reporter_name
from alerts a
join alert_types t on t.id = a.type_id
left join public.profiles p on p.id = a.reporter_id
where a.status = 'active'
  and a.last_confirmed_at > now() - interval '24 hours';

-- =====================================================================
-- 7. ROW LEVEL SECURITY POLICIES
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.alert_types enable row level security;
alter table public.alerts enable row level security;
alter table public.votes enable row level security;
alter table public.flags enable row level security;
alter table public.water_events enable row level security;
alter table public.app_settings enable row level security;
alter table public.contact_messages enable row level security;

drop policy if exists "read types" on public.alert_types;
create policy "read types" on public.alert_types for select using (true);

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select using (id = auth.uid());

-- =====================================================================
-- 8. GRANTS & REVOKES
-- =====================================================================
grant select on public.alerts_live to anon, authenticated;

revoke execute on function
  public.report_alert(text, float8, float8, text, text, text, text),
  public.cast_vote(uuid, text, float8, float8),
  public.flag_alert(uuid),
  public.report_water(text, float8, float8),
  public.add_alert_type(text, text),
  public.get_my_stats(),
  public.set_my_block(text),
  public.get_my_block(),
  public.send_contact_message(text)
from public, anon;

grant execute on function
  public.report_alert(text, float8, float8, text, text, text, text),
  public.cast_vote(uuid, text, float8, float8),
  public.flag_alert(uuid),
  public.report_water(text, float8, float8),
  public.add_alert_type(text, text),
  public.get_my_stats(),
  public.set_my_block(text),
  public.get_my_block(),
  public.send_contact_message(text)
to authenticated;

grant execute on function
  public.water_usual(float8, float8),
  public.get_block_leaderboard()
to anon, authenticated;

-- =====================================================================
-- 9. STORAGE BUCKET & POLICY
-- =====================================================================
insert into storage.buckets (id, name, public)
values ('alert-photos', 'alert-photos', true)
on conflict do nothing;

update storage.buckets
set file_size_limit = 2097152,
    allowed_mime_types = array['image/jpeg']
where id = 'alert-photos';

drop policy if exists "upload own photos" on storage.objects;
create policy "upload own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'alert-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- =====================================================================
-- 10. REALTIME PUBLICATION
-- =====================================================================
do $$
begin
  alter publication supabase_realtime add table public.alerts;
exception when duplicate_object then
  null;
end $$;
