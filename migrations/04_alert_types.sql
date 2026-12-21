-- Task 6 Migration: Extend existing public.alert_types for custom user-added problem types.
-- Safe to run twice (idempotent). Run in Supabase > SQL Editor (project osiyvcayfhhkejapezzp).
-- NOTE: Does NOT modify alerts_live, report_alert, points, or any other RPC.

-- 1. Add new columns to existing alert_types (keeps existing id, slug, label_en, lifespan_hours intact).
alter table public.alert_types add column if not exists icon text not null default 'generic';
alter table public.alert_types add column if not exists agency text not null default 'Concerned local authority';
alter table public.alert_types add column if not exists is_builtin boolean not null default false;
alter table public.alert_types add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.alert_types add column if not exists created_at timestamptz not null default now();

-- 2. Update the 9 built-in rows by slug only (lifespan_hours untouched so freshness stays identical).
update public.alert_types set icon = 'flood',   agency = 'KWSC (water and sewerage)',   is_builtin = true where slug = 'flood';
update public.alert_types set icon = 'gutter',  agency = 'KWSC (water and sewerage)',   is_builtin = true where slug = 'gutter';
update public.alert_types set icon = 'manhole', agency = 'KWSC (water and sewerage)',   is_builtin = true where slug = 'manhole';
update public.alert_types set icon = 'garbage', agency = 'SSWMB (solid waste board)',   is_builtin = true where slug = 'garbage';
update public.alert_types set icon = 'road',    agency = 'Town / union committee',      is_builtin = true where slug = 'road';
update public.alert_types set icon = 'power',   agency = 'K-Electric',                  is_builtin = true where slug = 'power';
update public.alert_types set icon = 'light',   agency = 'K-Electric / town committee', is_builtin = true where slug = 'light';
update public.alert_types set icon = 'wire',    agency = 'K-Electric',                  is_builtin = true where slug = 'wire';
update public.alert_types set icon = 'block',   agency = 'Town / union committee',      is_builtin = true where slug = 'block';

-- 3. Case-insensitive unique index on label_en (slug already has a UNIQUE constraint).
create unique index if not exists alert_types_label_lower_idx
  on public.alert_types (lower(label_en));

-- 4. Ensure RLS allows public read only (no direct insert/update/delete).
alter table public.alert_types enable row level security;
drop policy if exists "read types" on public.alert_types;
create policy "read types" on public.alert_types for select using (true);

-- 5. RPC to add a custom problem type (returns the new or existing slug).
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
    raise exception 'Please log in first to add a problem type';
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

  -- Build slug: lowercase, spaces/hyphens become underscores, strip edge underscores.
  v_slug := btrim(lower(regexp_replace(v_label, '[ -]+', '_', 'g')), '_');
  if v_slug = '' then
    raise exception 'Please enter a valid problem name';
  end if;

  -- If slug or case-insensitive label already exists, return the existing slug (no error).
  select slug into v_exist
  from public.alert_types
  where slug = v_slug or lower(label_en) = lower(v_label)
  limit 1;
  if v_exist is not null then
    return v_exist;
  end if;

  -- Daily limit: max 3 new types per user in the last 24 hours.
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

revoke execute on function public.add_alert_type(text, text) from public, anon;
grant execute on function public.add_alert_type(text, text) to authenticated;
