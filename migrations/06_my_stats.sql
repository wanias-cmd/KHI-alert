-- Task 8 Migration: Server-side participation stats and badges for My dashboard.
-- Safe to run twice (idempotent). Run in Supabase > SQL Editor (project osiyvcayfhhkejapezzp).
-- NOTE: Does NOT change any trust rule, points rule, RLS policy, or other RPC.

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
    raise exception 'Please log in first to view your dashboard';
  end if;

  -- Left join profiles onto auth.users so users without a profiles row still get a result.
  select
    coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(u.raw_user_meta_data->>'name'), ''), 'Neighbour'),
    coalesce(p.points, 0),
    coalesce(p.created_at, u.created_at)
  into v_name, v_points, v_since
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = v_uid;

  -- Alerts reported by this user.
  select
    count(*)::int,
    count(*) filter (where a.status = 'active')::int,
    count(*) filter (where t.slug = 'light')::int
  into v_reports_total, v_reports_active, v_light_reports
  from public.alerts a
  join public.alert_types t on t.id = a.type_id
  where a.reporter_id = v_uid;

  -- Distinct alerts confirmed with 'still_there' (all time).
  select count(distinct v.alert_id)::int
  into v_confirmations_given
  from public.votes v
  where v.voter_id = v_uid
    and v.vote_type = 'still_there';

  -- Distinct alerts confirmed with 'still_there' in the last 7 days, EXCLUDING the user's own alerts.
  select least(3, count(distinct v.alert_id))::int
  into v_weekly_quest
  from public.votes v
  join public.alerts a on a.id = v.alert_id
  where v.voter_id = v_uid
    and v.vote_type = 'still_there'
    and v.created_at > now() - interval '7 days'
    and a.reporter_id is distinct from v_uid;

  -- Distinct alerts this user voted 'fixed' on that are now closed (status = 'fixed').
  select count(distinct v.alert_id)::int
  into v_fixes_closed
  from public.votes v
  join public.alerts a on a.id = v.alert_id
  where v.voter_id = v_uid
    and v.vote_type = 'fixed'
    and a.status = 'fixed';

  -- Water taps logged by this user (public.water_events.user_id).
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

revoke execute on function public.get_my_stats() from public, anon;
grant execute on function public.get_my_stats() to authenticated;
