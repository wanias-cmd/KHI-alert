-- Task 2 Migration: Store road address with alerts.
-- Safe to run twice (idempotent). Run this in Supabase > SQL Editor (project osiyvcayfhhkejapezzp).

-- 1. Add the address column if it does not already exist.
alter table public.alerts add column if not exists address text;

-- 2. Recreate alerts_live with address as the LAST column (keeps create or replace view valid).
create or replace view public.alerts_live as
select a.id, t.slug, t.label_en,
       st_y(a.location::geometry) as lat, st_x(a.location::geometry) as lng,
       a.gali, a.note, a.photo_path, a.created_at, a.last_confirmed_at,
       1 + (select count(*) from votes v where v.alert_id = a.id and v.vote_type = 'still_there') as confirms,
       (a.base_strength * power(0.5, (extract(epoch from (now() - a.last_confirmed_at)) / 3600.0) / t.lifespan_hours))::float8 as freshness,
       a.address
from alerts a join alert_types t on t.id = a.type_id
where a.status = 'active';

grant select on public.alerts_live to anon, authenticated;

-- 3. Drop the old 6-argument report_alert signature so we don't leave two overloads.
drop function if exists public.report_alert(text, float8, float8, text, text, text);

-- 4. Recreate report_alert with p_address (all existing trust rules unchanged).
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
  insert into alerts (type_id, reporter_id, location, gali, note, photo_path, address)
  values (
    v_type,
    auth.uid(),
    v_pt,
    left(p_gali, 40),
    left(nullif(p_note, ''), 100),
    p_photo,
    left(nullif(btrim(p_address), ''), 200)
  ) returning id into v_id;
  return v_id;
end $$;

grant execute on function public.report_alert(text, float8, float8, text, text, text, text) to authenticated;
