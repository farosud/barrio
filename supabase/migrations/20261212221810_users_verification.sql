-- Ticket 003: email verification and the age gate.
--
-- email_verified_at is our own flag, separate from auth.users.email_confirmed_at.
-- GoTrue's "confirm email before sign in" setting is all-or-nothing (it either
-- autoconfirms at signup with no email sent, or blocks sign-in - and therefore
-- browsing - entirely until confirmed), so ticket 003 lets GoTrue autoconfirm
-- and sign a member in right away, and tracks our own, independent
-- verification step (a 6-digit code / magic link sent via
-- supabase.auth.signInWithOtp, see lib/auth) in this column. RSVP and propose
-- check this column (via lib/policy), not auth.users.email_confirmed_at.
--
-- is_adult_confirmed records the sign-up age gate ("confirmo que tengo 18
-- años o más"). It is set from the signUp() call's user metadata, at the
-- same moment the account is created - a user who did not check the box
-- never reaches a successful signUp() call (enforced in the sign-up Server
-- Action), so this is an audit record, not the enforcement point itself.

alter table public.users
  add column email_verified_at timestamptz,
  add column is_adult_confirmed boolean not null default false;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, is_adult_confirmed)
    values (new.id, coalesce((new.raw_user_meta_data ->> 'is_adult_confirmed')::boolean, false));
  insert into public.profiles (user_id) values (new.id);
  insert into public.profile_private (user_id) values (new.id);
  insert into public.preferences (user_id) values (new.id);
  return new;
end;
$$;

-- Members edit their own age-gate record implicitly through sign-up, and
-- the verify flow (lib/auth) sets email_verified_at after a successful
-- supabase.auth.verifyOtp() - both run as the member's own session, so they
-- need to update their own `users` row (ticket 002 only granted select).
create policy "users update own row"
  on public.users for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());
