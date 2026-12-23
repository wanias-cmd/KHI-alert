-- Task 12 Migration: Storage limits + real block leaderboard.
-- Safe to run twice (idempotent). Run in Supabase > SQL Editor (project osiyvcayfhhkejapezzp).
-- NOTE: Does NOT change profiles RLS ("read own profile" stays as-is) or any existing trust/points rule.

-- 1. Storage bucket limits (2 MB max, JPEG only).
update storage.buckets
set file_size_limit = 2097152,
    allowed_mime_types = array['image/jpeg']
where id = 'alert-photos';

-- 2. Add block_name to profiles for the block leaderboard.
alter table public.profiles add column if not exists block_name text;

-- 3. Save or clear the current user's block name (authenticated only).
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

revoke execute on function public.set_my_block(text) from public, anon;
grant execute on function public.set_my_block(text) to authenticated;

-- 4. Top 10 blocks by combined member points (only blocks with 2+ members; no user names/ids/emails).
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

grant execute on function public.get_block_leaderboard() to anon, authenticated;

-- 5. Read the current user's own block name (authenticated only).
create or replace function public.get_my_block()
returns text
language sql stable security definer set search_path = public as $$
  select block_name from public.profiles where id = auth.uid();
$$;

revoke execute on function public.get_my_block() from public, anon;
grant execute on function public.get_my_block() to authenticated;
