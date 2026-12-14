-- P0 gap: the 18+ age gate for people who did not come through the email
-- sign-up form (spec 3.1: "Member under 18: blocked at sign-up (age
-- confirmation)").
--
-- Email sign-up already makes the member tick "confirmo que tengo 18 años o
-- más" and stores it in users.is_adult_confirmed (ticket 003). Someone who
-- signs in with Google never saw that checkbox, so is_adult_confirmed stayed
-- false and nothing looked at it. The retroactive gate at /conducta (the one
-- that already asks for the code of conduct) now also asks for the age
-- confirmation when it is missing, and the two entrance gates (app/page.tsx
-- and app/onboarding/page.tsx) hold anyone with is_adult_confirmed = false
-- there.
--
-- The age is a self-attestation by decision (spec: "age confirmation", no
-- birthdate field); nothing is stored but the boolean.
--
-- confirm_adult() is the one write: it sets the caller's own flag to true.
-- It is idempotent and never turns the flag back to false.

create function public.confirm_adult()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'confirm_adult requires an authenticated caller';
  end if;

  update public.users set is_adult_confirmed = true where id = caller and not is_adult_confirmed;
end;
$$;

revoke execute on function public.confirm_adult() from public, anon;
grant execute on function public.confirm_adult() to authenticated;
