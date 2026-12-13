-- Ticket 020: checkin_window() (the SQL mirror of
-- lib/checkin/window.ts - keep both in sync) and
-- get_or_create_my_checkin_token(), the only way "mi entrada" gets a
-- token to put in its QR.

-- The check-in window as a timestamptz range, inclusive on both edges:
-- opens 2 hours before start_at, closes 3 hours after the plan's
-- effective end (end_at, or start_at + 3 hours when the host set none -
-- the same default ticket 009's feedback window uses).
create or replace function public.checkin_window(p_start_at timestamptz, p_end_at timestamptz)
returns tstzrange
language sql
immutable
as $$
  select tstzrange(
    p_start_at - interval '2 hours',
    coalesce(p_end_at, p_start_at + interval '3 hours') + interval '3 hours',
    '[]'
  );
$$;

-- Returns the caller's own check-in token for an event, creating one the
-- first time it's asked for. Requires a going RSVP for that event - a
-- member who isn't going (or never RSVP'd) gets a clear error instead of
-- a token for a plan they're not attending.
-- search_path includes extensions: pgcrypto's gen_random_bytes() lives
-- there on this stack, not public (same as ticket 010's hmac()/digest()
-- - see 20261213070003_ticket010_reminders.sql's comment).
create or replace function public.get_or_create_my_checkin_token(p_event_id uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  caller uuid := auth.uid();
  rsvp_row public.rsvps;
  existing_token text;
  new_token text;
begin
  if caller is null then
    raise exception 'get_or_create_my_checkin_token requires an authenticated caller';
  end if;

  select * into rsvp_row
  from public.rsvps
  where event_id = p_event_id and user_id = caller and status = 'going';

  if rsvp_row.id is null then
    raise exception 'necesitás estar yendo a este plan para tener una entrada';
  end if;

  select token into existing_token from public.rsvp_checkin_tokens where rsvp_id = rsvp_row.id;
  if existing_token is not null then
    return existing_token;
  end if;

  -- 24 random bytes = 192 bits, hex-encoded (48 chars) - pgcrypto's CSPRNG.
  new_token := encode(gen_random_bytes(24), 'hex');
  insert into public.rsvp_checkin_tokens (rsvp_id, token) values (rsvp_row.id, new_token);
  return new_token;
end;
$$;

revoke execute on function public.get_or_create_my_checkin_token(uuid) from public;
grant execute on function public.get_or_create_my_checkin_token(uuid) to authenticated;
