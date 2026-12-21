-- Task 1 Migration: Real login profiles trigger, backfill, and anon read for water_usual.
-- Safe to run twice (idempotent). Run this in Supabase > SQL Editor.

-- 1. Create or replace the trigger function so every new user gets a profiles row
--    with the display name passed via options: { data: { name } } at sign-up.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', 'Neighbour'));
  return new;
end $$;

-- 2. Safely recreate the trigger on auth.users.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- 3. Backfill any existing auth.users rows that do not have a profiles row yet.
insert into public.profiles (id, display_name)
select id, coalesce(raw_user_meta_data->>'name', 'Neighbour')
from auth.users
where id not in (select id from public.profiles)
on conflict (id) do nothing;

-- 4. Allow logged-out visitors to read usual water arrival times on the map.
grant execute on function public.water_usual(float8, float8) to anon, authenticated;
