-- Task 13A Migration: Real contact messages (public.contact_messages, send_contact_message).
-- Safe to run twice (idempotent). Run in Supabase > SQL Editor (project osiyvcayfhhkejapezzp).

-- 1. Contact messages table (RLS enabled with NO policies; readable only in Supabase Table Editor).
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid references auth.users(id) on delete set null,
  sender_name text,
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists contact_messages_sender_created_idx
  on public.contact_messages (sender_id, created_at desc);

alter table public.contact_messages enable row level security;

-- 2. Send a contact message to the app team (authenticated only).
create or replace function public.send_contact_message(p_message text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_msg text;
begin
  if v_uid is null then
    raise exception 'Please log in first';
  end if;

  -- Collapse whitespace runs to one space and trim first.
  v_msg := btrim(regexp_replace(coalesce(p_message, ''), '\s+', ' ', 'g'));

  -- Reject ASCII control characters.
  if v_msg ~ E'[\\x00-\\x1F\\x7F]' then
    raise exception 'Message contains invalid characters';
  end if;

  -- Check normalized length (2 to 500 characters).
  if char_length(v_msg) < 2 or char_length(v_msg) > 500 then
    raise exception 'Message must be 2 to 500 characters';
  end if;

  -- Max 3 messages per user per 24 hours.
  if (select count(*) from public.contact_messages
      where sender_id = v_uid and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'Daily message limit reached (max 3 per 24 hours)';
  end if;

  -- Reject identical normalized message from the same user within 1 hour.
  if exists (select 1 from public.contact_messages
             where sender_id = v_uid
               and message = v_msg
               and created_at > now() - interval '1 hour') then
    raise exception 'You already sent that message recently';
  end if;

  select coalesce(nullif(btrim(p.display_name), ''), 'Neighbour')
  into v_name
  from public.profiles p
  where p.id = v_uid;

  if v_name is null then
    v_name := 'Neighbour';
  end if;

  insert into public.contact_messages (sender_id, sender_name, message)
  values (v_uid, v_name, v_msg);
end $$;

revoke execute on function public.send_contact_message(text) from public, anon;
grant execute on function public.send_contact_message(text) to authenticated;
