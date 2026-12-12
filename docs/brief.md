# Kickoff brief

Approved by Emi on 12 Dec 2026.

## Product

Barrio is a community app where long-term communities share a weekly event calendar. Members join or create communities and invite people, propose events (with permission levels by event type), RSVP, give post-event feedback, link events from Luma and other sites, and get suggestions based on what they like. It is used through a clean mobile-first UI in the Overtone style (dark, warm, editorial; nothing copied from Overtone), or through a member's own AI agent via an MCP server and API. Sign-in is Google or email and password. Onboarding asks one question per screen, with an optional step to paste in an answer from the person's own agent.

Communities can optionally charge a monthly membership fee later, with Barrio taking a cut. Payments are P2.

The first community is **Faro**, Emi's Crecimiento community (4,000+ people).

The full spec lives outside this repo on Emi's shared workspace (`barrio-full-spec.md`, sections 1 to 11, with mockups 00 to 22). Tickets reference spec sections by number.

## Approved decisions (12 Dec 2026)

- **Ship P0a first, P0b later.** P0a is the core weekly loop; the rest of the spec's P0 follows in P0b (backlog in `docs/tickets/README.md`).
- **A small read-only MCP server is in P0.** One server for all communities, with the community chosen per call. Read tools only: list my communities, weekly feed, event detail, my RSVPs. No writes.
- **Local only.** No Vercel, no hosted Supabase, no Resend account. Development and tests run against local Supabase.
- **Repo:** `farosud/barrio`, private.
- **Fixed default permissions in P0.** No per-community permission matrix editing.
- **Feed cards show a reason line and no match percentage.**
- **P0a gets a simple "repeat weekly" option on events** for Faro's recurring plans. Full series stay in P1.
- **One MCP server** for all communities.
- **Process:** Claude Code on Emi's laptop, pstack workflow, small PRs tied to tickets, Emi approves every merge, nobody pushes to `main`.

## P0a scope

- Google and email/password sign-in, email verification, invite landing
- 9-screen onboarding plus the optional agent paste (regex personal-data stripping in P0a)
- Profile and interests
- Faro as one invite-only community, invite links and codes
- Fixed default roles and the event permission matrix
- Proposing events from scratch or from a Luma link, with "repeat weekly"
- Approval queue
- RSVP and waitlist
- Weekly feed v0 with a reason line on every card
- Post-event feedback
- Email reminders and ICS
- Report and block
- Read-only MCP server

## Parked

Billing questions stay open until Emi decides, and don't block P0: whether Mercado Pago subscriptions can split the fee to the community owner, and which foreign company Stripe would need for USD.
