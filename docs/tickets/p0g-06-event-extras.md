# Ticket P0G-06 — Accessibility notes and WhatsApp group link

**Status:** in review
**Branch:** `feat/event-extras`
**Spec:** 3.6 fields ("WhatsApp group link", "accessibility notes")

## Scope

- `events.accessibility_notes` (up to 500 characters), visible to every member of the community.
- `event_whatsapp_links`: the link lives in its own table with the same read policy as the online link (going, host, co-host, organizer, admin).
- `set_event_extras()` (security definer, authenticated only, revoked from PUBLIC and anon): host, co-hosts, organizers and admins. Validates `https://chat.whatsapp.com/...` or `wa.me` links. Added to the definer allowlist test and the sec-01 table.
- Both fields on the propose and edit forms; the event page shows the notes to everyone and the WhatsApp link only to people who are going or manage the plan.
- Changing only these fields doesn't bump the calendar sequence or notify guests.

## Acceptance criteria

- `lib/events/extras.test.ts` and `supabase/tests/event_extras_test.sql` (11 assertions).
