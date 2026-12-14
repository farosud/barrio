# Ticket P0G-16 — age minimum (18+) for every way of signing in

**Status:** in review
**Branch:** `feat/age-gate`
**Spec:** 3.1 edge cases ("Member under 18: blocked at sign-up (age confirmation), communities can raise the minimum") and 3.6 (event field "age minimum")

## What already existed

Email sign-up has a required checkbox, "confirmo que tengo 18 años o más" (ticket 003): the Server Action refuses to create the account without it and stores `users.is_adult_confirmed`. The age is a self-attestation, with no birthdate field. The spec says "age confirmation", and the code of conduct says the same.

## The gap

Nothing else ever asked. Someone who signs in with Google never saw the checkbox, so `is_adult_confirmed` stayed false and nothing read it.

## What this adds

- `confirm_adult()` (security definer, authenticated only, in the allowlist test): sets the caller's own `is_adult_confirmed` to true. Idempotent, never turns it back to false.
- The retroactive gate at `/conducta` (the one for the code of conduct) now also asks for "confirmo que tengo 18 años o más" when the flag is false, and only the boxes still missing are shown. The Server Action reads what is missing from the database, so a box can't be skipped by leaving it out of the request.
- The two entrance gates, `app/page.tsx` and `app/onboarding/page.tsx`, send anyone with `is_adult_confirmed = false` there, the same way they already did for a missing conduct acceptance. A Google sign-in always lands on one of them first (`/auth/callback` goes to `/`).
- Accounts that already have the flag (every email sign-up, Emi, demo and QA accounts) see no change.

## Not built, needs a decision (listed as questions)

1. **Event "age minimum" and communities "can raise the minimum".** Both need to know a member's age, and the spec stores only "18 or older". Options: (a) collect a birth year or birthdate at onboarding (new personal data, and it changes the "age confirmation" decision), (b) let an event say "solo +21" as text only, with nothing enforced, (c) leave both out of P0. Which one?
2. **Enforcement beyond the gates.** Like the code of conduct, the gate is an entrance gate (`/` and onboarding), not a check inside every write function. A signed-in member without the flag who types a deep link to a community page can browse until they hit `/`. Should joining and creating also refuse in the database (`redeem_invite`, `request_to_join`, `create_community`)? It means touching those three functions.

## Tests

- `supabase/tests/age_gate_test.sql` (8 assertions): grants, no session refused, the caller's flag set and nobody else's, idempotent.
- `e2e/conduct.spec.ts`: a member whose flag is cleared is sent to `/conducta`, sees only the age checkbox, ticks it and continues, and is not gated again.
