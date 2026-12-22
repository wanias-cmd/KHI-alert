-- Task 9 Migration: Fix known issues 1 and 2.
-- Safe to run twice (idempotent). Run in Supabase > SQL Editor (project osiyvcayfhhkejapezzp).
-- NOTE: Does NOT change any other trust rule, points rule, grant, or RPC.

-- 1. report_water: add the same Karachi bounding-box check as report_alert.
create or replace function public.report_water(p_event text, p_lng float8, p_lat float8) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then raise exception 'Please wait a moment and try again (signing in)'; end if;
  if p_event not in ('started','stopped') then raise exception 'Invalid event'; end if;
  if p_lat not between 24.4 and 25.5 or p_lng not between 66.5 and 67.6 then raise exception 'That spot is outside Karachi'; end if;
  if (select count(*) from water_events where user_id = auth.uid() and created_at > now() - interval '1 day') >= 6 then
    raise exception 'Water tap limit reached for today'; end if;
  insert into water_events (user_id, location, event) values (auth.uid(), st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, p_event);
  update profiles set points = points + 1 where id = auth.uid();
end $$;

revoke execute on function public.report_water(text, float8, float8) from public, anon;
grant execute on function public.report_water(text, float8, float8) to authenticated;

-- 2. cast_vote: block reporters from confirming their own alert with 'still_there'.
create or replace function public.cast_vote(p_alert uuid, p_type text, p_lng float8, p_lat float8)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_alert alerts%rowtype; v_pt geography := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
        v_radius numeric := (select value from app_settings where key = 'confirm_radius_m');
begin
  if auth.uid() is null then raise exception 'Please wait a moment and try again (signing in)'; end if;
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

revoke execute on function public.cast_vote(uuid, text, float8, float8) from public, anon;
grant execute on function public.cast_vote(uuid, text, float8, float8) to authenticated;
