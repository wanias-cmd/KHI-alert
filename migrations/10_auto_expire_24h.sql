-- Task 13 Migration: Automatically hide alerts after 24 hours without confirmation or fix.
-- Safe to run twice (idempotent). Run in Supabase > SQL Editor (project osiyvcayfhhkejapezzp).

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

grant select on public.alerts_live to anon, authenticated;
