-- Demo alerts so the map is useful on day one. Run AFTER supabase.sql.
-- Move these to YOUR area: change the coordinates (lng, lat) to places in your real neighbourhood.
insert into public.alerts (type_id, location, gali, note, last_confirmed_at, created_at)
select t.id, st_setsrid(st_makepoint(v.lng, v.lat), 4326)::geography, v.gali, v.note, now() - v.age, now() - v.age
from (values
  ('manhole', 67.0040, 24.8625, 'Lane 4',      'Cover missing near the corner shop', interval '5 hours'),
  ('gutter',  66.9985, 24.8590, 'Lane 2',      'Overflowing since morning',          interval '3 hours'),
  ('power',   67.0075, 24.8610, 'Main gali',   'Load shedding',                      interval '1 hour'),
  ('garbage', 67.0020, 24.8575, 'Block C',     'Heap near the park gate',            interval '20 hours'),
  ('light',   67.0055, 24.8645, 'Lane 7',      'Streetlight out, very dark',         interval '2 days'),
  ('road',    66.9965, 24.8630, 'Lane 1',      'Road dug up for pipe repair',        interval '1 day')
) as v(slug, lng, lat, gali, note, age)
join public.alert_types t on t.slug = v.slug;
