# Ticket 006 — Events, proposing, weekly repeat and link import

**Status:** open  
**Branch:** `ticket/006-events-propose`  
**Depends on:** tickets 004, 005  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Let members propose plans from scratch or from any public event link (Luma, Meetup, Eventbrite, Partiful or another site), publish instantly or send to review according to the fixed permissions, and repeat a plan weekly for Faro's recurring plans.

## Scope

- **IRL + online:** events can be presencial, online or híbrido. Data model: \`location_type\` enum (\`in_person\` | \`online\` | \`hybrid\`, default \`in_person\`) and \`online_url\` (text, nullable). \`online_url\` is required when \`location_type\` is \`online\` or \`hybrid\`; the physical place is not used for \`online\`.
  - Propose form has a format selector: **Presencial / Online / Híbrido**. Online shows a field for the call or stream link (Meet, Zoom, X Spaces, YouTube, Discord or any http(s) URL) and hides the address. Híbrido shows both the place and the link.
  - New event types: **llamada grupal** and **podcast / en vivo** (people can join as listeners or speakers).
  - **\`online_url\` is RSVP-gated:** only members with an RSVP of "going" (and the host/organisers) can read it. It is not returned in feed, event detail, API or MCP responses for anyone else, enforced in the API/service layer and RLS views, with tests.
- Event fields for P0a: title, type, description, cover, start and end (community time zone), zone, optional private address hidden until RSVP, capacity, visibility (community by default), co-hosts, tags.
- **Max people ('cupo máximo'):** a required whole-number field on the form (1 to 9999, digits only, quick picks 6, 12, 20, 40). When it is full, new RSVPs go to the waitlist (ticket 008). It is the event's capacity field, shown as "X de N" on cards and detail.
- Propose flow (mockup 06): paste a link or choose "crear sin link" (an explicit button, so creating a plan without any link is obvious), type picker showing what the member can publish, details, then "publicar en faro" or "enviar a revisión".
- Permission outcome from `lib/policy`: publish now, pending approval, or not allowed.
- **Repeat weekly:** a simple option on an event that creates the next occurrences (default 8 weeks) as separate events sharing a repeat group. Editing or cancelling one occurrence affects only that occurrence in P0a.
- **Generic link import:** the field label is "pegar link (Luma, Meetup, Eventbrite, Partiful, cualquier web)". For any public http(s) page, read Open Graph and JSON-LD Event data (name, start, end, location, image), prefill the form and keep the source URL; a "traer" button also triggers the import. Only public pages are fetched; requests are limited to http(s) public hosts.
  - Recognised hosts (Luma, Meetup, Eventbrite, Partiful) may get host-specific parsing when the generic read is not enough, and are labelled in the UI ("datos importados de Meetup"). Other sites use the generic fallback and are labelled "otra web".
  - Failures fall back to manual entry with a message. The prefilled form is always editable.
- **Audience** ("¿a quién le llega?"): `everyone` ("mandar a todos en Faro") or `scout` ("scoutear gente a la que le copa esto"). The event stores `audience` and, for scout, the list of invited member ids. In this ticket only `everyone` is functional; the scout picker (a preview of about 5 suggested members, each with a one-line reason, each removable) is delivered by ticket 012. The scout option can stay hidden or disabled until then.
- Event detail page (mockup 05) without RSVP actions (ticket 008).
- Report entry point on events (basic report form).

## Out of scope

- Full recurring series: rules, skip dates, follow series, attend all (P1).
- Luma calendar sync and Eventbrite or Meetup API integrations (later). Public-page link import is in scope.
- Scout matching and the invite preview (ticket 012).
- Paid tickets, venues directory, co-host management beyond adding names (later / P1).
- Approval queue UI (ticket 007).

## Acceptance criteria

- A member can create a casual meetup that publishes immediately, in under 60 seconds on mobile.
- The format selector switches the form: Online hides the address and shows the link field; Híbrido shows both; Presencial shows only the address.
- An online or hybrid event cannot be submitted without a valid http(s) link; the saved event has the matching `location_type`.
- `online_url` is only returned to members who RSVP'd "going", the host and organisers; other members, and the read-only MCP, get the event without the link (tested).
- A member's workshop or dinner proposal is saved as pending approval.
- With "repeat weekly" on, the chosen number of weekly occurrences is created with correct dates in the community time zone.
- Importing a public link from a test fixture fills title, date, place and cover, and keeps the source URL, for a Luma fixture, a Meetup fixture, an Eventbrite fixture, a Partiful fixture and a generic page with JSON-LD; a page with no event data falls back to manual entry with a message.
- A member can create a plan without any link by choosing "crear sin link"; no link field is required or shown in that mode.
- The max people field only accepts whole numbers of 1 or more, and the event capacity equals the value saved.
- The event stores its audience (`everyone` or `scout`) and invited member ids when scout is used.
- Exact address of a private event is hidden from members who have not RSVP'd.

## Spec references

- Section 3.6 (events, import, recurring), section 3.5 (permission matrix), section 3.8 (proposing), mockups 05, 06. Approved decision: simple "repeat weekly" in P0a, full series in P1. Emi's requests of 12 Dec 2026 (max people, links beyond Luma or no link, audience choice) are validated in the clickable prototype.
