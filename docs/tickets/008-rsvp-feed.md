# Ticket 008 — RSVP, waitlist and weekly feed v0

**Status:** open  
**Branch:** `ticket/008-rsvp-feed`  
**Depends on:** tickets 006, 007  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Let members RSVP to plans and see "esta semana en faro": the next 7 days, ranked for them, with a reason on every card.

## Scope

- RSVP states for P0a: going, maybe, waitlist, not going, cancelled. Optimistic UI, rolled back on error. Idempotent writes.
- Capacity: full events send new RSVPs to the waitlist; a cancellation promotes the next person in order.
- Weekly feed (mockup 04): community header, day strip Monday to Sunday, hero pick, ranked list, RSVP pill per card.
- Ranking v0: weighted score = 0.30 interest similarity + 0.20 time fit + 0.15 social + 0.10 zone + 0.10 format fit + 0.10 host quality + 0.05 novelty, with hard filters (age, blocked people). Signals we don't have yet use neutral defaults.
- **Reason line:** every card shows one honest reason built from templates from its top contributing signals ("porque te gusta correr", "van 3 que conocés"). **No match percentage or score is shown anywhere.**
- Cold start: onboarding answers plus community popularity. Empty states for a day or week with nothing planned.
- Event detail with RSVP buttons (mockup 05) and "por qué te recomendamos" explanation.

## Out of scope

- Learned ranking v1, embeddings (P1).
- "Less of this" / "not interested" controls (follow-up).
- Paid RSVPs and checkout (P2).
- Day view refinements and "todas" across communities (later).

## IRL + online in the feed (added 12 Dec 2026)

- Feed cards and the event detail show a small chip "online" or "híbrido" for events whose \`location_type\` is \`online\` or \`hybrid\`. Online events show "online" instead of a place.
- The feed has a format filter: **todos / presencial / online**. "online" shows online and hybrid events; "presencial" shows in-person and hybrid events; "todos" shows everything. The filter combines with the day strip.
- The event detail shows the online link only to members who RSVP'd "going" (see ticket 006); others see "se muestra cuando te anotás con voy".

## Acceptance criteria

- Members can RSVP, change and cancel; counts update correctly; the waitlist promotes in order on cancellation.
- Every feed card has a reason line, and no card, detail or explanation shows a percentage or score (tested).
- Feed shows only published events in the member's community for the next 7 days, and hides events hosted by blocked people.
- At most 2 cards of the same type in the top 5.
- A member who skipped onboarding still gets a feed from popularity.
- Online and hybrid events show their chip in the feed and detail.
- The format filter shows the right events for todos, presencial and online, with hybrid events in both presencial and online.
- The online link is hidden until the member RSVPs "going", and appears right after.

## Spec references

- Section 3.7 (weekly feed and ranking v0), section 3.6 (RSVP, capacity, waitlist), section 1 (principle: explain every recommendation), mockups 04, 05, 13. Approved decision: reason line, no match %.
