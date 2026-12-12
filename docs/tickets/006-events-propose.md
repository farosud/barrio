# Ticket 006 — Events, proposing, weekly repeat and Luma link import

**Status:** open  
**Branch:** `ticket/006-events-propose`  
**Depends on:** tickets 004, 005  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Let members propose plans from scratch or from a Luma link, publish instantly or send to review according to the fixed permissions, and repeat a plan weekly for Faro's recurring plans.

## Scope

- Event fields for P0a: title, type, description, cover, start and end (community time zone), zone, optional private address hidden until RSVP, capacity, visibility (community by default), co-hosts, tags.
- Propose flow (mockup 06): paste link or from scratch, type picker showing what the member can publish, details, then "publicar en faro" or "enviar a revisión".
- Permission outcome from `lib/policy`: publish now, pending approval, or not allowed.
- **Repeat weekly:** a simple option on an event that creates the next occurrences (default 8 weeks) as separate events sharing a repeat group. Editing or cancelling one occurrence affects only that occurrence in P0a.
- Luma link import: paste a public Luma URL; read Open Graph and JSON-LD Event data (name, start, end, location, image), prefill the form, keep the source URL. Only public pages are fetched; requests are limited to http(s) public hosts.
- Event detail page (mockup 05) without RSVP actions (ticket 008).
- Report entry point on events (basic report form).

## Out of scope

- Full recurring series: rules, skip dates, follow series, attend all (P1).
- Eventbrite and Meetup import, Luma calendar sync (later).
- Paid tickets, venues directory, co-host management beyond adding names (later / P1).
- Approval queue UI (ticket 007).

## Acceptance criteria

- A member can create a casual meetup that publishes immediately, in under 60 seconds on mobile.
- A member's workshop or dinner proposal is saved as pending approval.
- With "repeat weekly" on, the chosen number of weekly occurrences is created with correct dates in the community time zone.
- Importing a public Luma link from a test fixture fills title, date, place and cover, and keeps the source URL; failures fall back to manual entry with a message.
- Exact address of a private event is hidden from members who have not RSVP'd.

## Spec references

- Section 3.6 (events, import, recurring), section 3.5 (permission matrix), section 3.8 (proposing), mockups 05, 06. Approved decision: simple "repeat weekly" in P0a, full series in P1.
