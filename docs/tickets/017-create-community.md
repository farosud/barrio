# Ticket 017 — Create a community in 5 steps (P0b)

**Status:** open, P0b  
**Branch:** `ticket/017-create-community`  
**Depends on:** tickets 003, 005  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Let a member create a new community in five steps and become its admin.

## Scope

- Five steps, one per screen with a progress bar: name and slug (unique, checked live), cover and accent color from a curated palette, access mode (public, request, invite-only), first organizers (invite by link), rules and code of conduct (template provided, editable).
- The creator becomes admin; the community gets an invite link.
- The switcher lists the new community and offers "crear".
- New SQL function creates the community and admin membership atomically.

## Out of scope

- Pricing and paid tiers (P2).
- Custom roles (dropped: Emi chose fixed roles).
- Cover upload to hosted storage: use a local file store or skip the image in local dev.

## Acceptance criteria

- Create community to first invite link in the five steps; duplicate slug is refused with a short message.
- The creator is admin; invited organizers join with the organizer role only if the inviter is admin.
- Access mode is stored and enforced on joining (invite-only joins only by invite until ticket 019).

## Tests

- Unit: slug rules, step validation.
- pgTAP: creation, admin membership, slug uniqueness, RLS. Slug `faro-test-017`.
- e2e: create a community end to end.

## Spec references

- Section 3.4 (communities), mockup 12.
