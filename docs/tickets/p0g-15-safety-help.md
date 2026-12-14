# Ticket P0G-15 — emergency info and "necesito ayuda"

**Status:** in review
**Branch:** `feat/safety-help`
**Spec:** 3.16 Safety and trust ("In-event help: 'necesito ayuda' button shares the event location with the host and organizers on call, shows 911"), screen table row "Safety: ... emergency info"

## Scope (minimum P0, in-app only)

- `/ayuda` ("ayuda y emergencias"): a static, public screen. 911 first, then what to do inside a plan, what to do after something happened (report, block, code of conduct) and what Barrio does not do. Linked from perfil.
- "necesito ayuda" on a plan (`/c/[slug]/events/[eventId]/ayuda`, reached from a card on the plan page): shows 911 first, then one button, "avisar a quienes organizan". The card and the button only appear for a member who is **going** to an **in-person or hybrid** plan **while the plan is happening** (the check-in window: 2 hours before the start to 3 hours after the end).
- `request_event_help(event_id)` (security definer, authenticated only, in the definer allowlist test) re-checks all of that in SQL and then writes one `safety_help_request` notice per person: the host, the co-hosts, and every organizer and admin of the community (`manages_event()`), except the requester. The notice shows in /avisos and as a push when push is on. It names the member and gives the plan's address (or zone) as the host entered it.
- Quiet hours do not hold it (the push job lets types starting with "safety" through). It has no preference switch. No email path exists for it.
- One request per member per plan per 10 minutes; a second tap inside that window returns the first answer and notifies nobody again. Rows live in `event_help_requests` (RLS: the requester and the plan's managers read them; no write policy). `user_id` is `on delete set null`, so the safety record survives an account deletion.

## Decisions taken from the spec

- 911 is the number the spec names, so it is the only number shown. The "llamar al 911" link is a plain `tel:` link the member taps; Barrio never calls, texts or emails anyone.
- "Shares the event location": the plan's own address/zone, never the member's position. The app does not read GPS.

## Open questions for Emi (not built, not guessed)

1. **"Organizers on call".** The spec has no on-call roster. Today every organizer and admin of the community, plus the host and co-hosts, is told. Faro has many organizers; should there be an on-call flag or a smaller list per plan?
2. **Other numbers.** Only 911 is shown. Add 107 (SAME, medical) and 144 (violence against women), or keep one number?
3. **Personal emergency contact.** The spec's trip and home checklists mention an emergency contact. Storing a third person's phone number is a privacy decision, so nothing like it is built.
4. **Help requests while the plan is not on.** Spec says nothing; today it is only offered inside the check-in window.

## Tests

- `supabase/tests/event_help_test.sql` (24 assertions): grants, every refusal (maybe, not RSVPed, outsider, online, outside the window, unknown plan), exactly the four managers notified with the member's name and the plan's address, no notice for the requester or other members, the 10-minute de-dup and the new request after it, and who can read the request rows.
- `lib/notifications/inbox.test.ts`, `lib/push/quiet-hours.test.ts`: copy and the quiet-hours exemption.
- `e2e/event-help.spec.ts`: `/ayuda` shows 911; a going member opens the plan during the window, sees 911, taps the button, and the host's /avisos shows the notice.
