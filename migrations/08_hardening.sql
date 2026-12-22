-- Task 11 Step 2 Migration: Hardening report_alert photo path validation and explicit revokes.
-- Safe to run twice (idempotent). Run in Supabase > SQL Editor (project osiyvcayfhhkejapezzp).
-- NOTE: Keeps all existing trust rules, bounds, duplicate check, rate limit, address handling, and points unchanged.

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
  if auth.uid() is null then raise exception 'Please wait a moment and try again (signing in)'; end if;

  -- Validate photo path: null/empty, or "<own auth uid>/...jpg", max 120 chars, safe chars only.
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

-- Explicit revokes from public and anon; authenticated only.
revoke execute on function public.report_alert(text, float8, float8, text, text, text, text) from public, anon;
grant execute on function public.report_alert(text, float8, float8, text, text, text, text) to authenticated;

revoke execute on function public.flag_alert(uuid) from public, anon;
grant execute on function public.flag_alert(uuid) to authenticated;
