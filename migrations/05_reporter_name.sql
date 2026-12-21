-- Task 7 Migration: Expose reporter display_name as reporter_name on alerts_live.
-- Safe to run twice (idempotent). Run in Supabase > SQL Editor (project osiyvcayfhhkejapezzp).
-- NOTE: Does NOT change profiles RLS, does NOT expose reporter_id or email, and
--       returns NULL for reporter_name when reporter_id is null (seeded alerts / deleted users).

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
where a.status = 'active';

grant select on public.alerts_live to anon, authenticated;
