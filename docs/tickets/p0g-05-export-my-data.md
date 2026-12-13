# Ticket P0G-05 — Download my data

**Status:** in review
**Branch:** `feat/export-my-data`
**Spec:** 3.5 action matrix ("export data: own data") and 3.22 (access requests under Law 25.326)

## Scope

- `GET /profile/export` returns a JSON file with the member's own rows, read with their own session (RLS): account flags, profile, private profile, preferences, memberships, RSVPs, hosted plans, feedback given, reports filed, blocks, notification settings and agent token metadata.
- Left out on purpose: reliability inputs (spec 3.9: never member-facing), token hashes and the calendar feed token, and other people's data.
- A "descargar mis datos" link on the profile.
- Not built: community export for admins (needs a decision on what to include).

## Acceptance criteria

- `lib/profile/export.test.ts`: every source is filtered to the member, and nothing reads reliability data or token secrets.
