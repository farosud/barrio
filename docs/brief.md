# Kickoff brief

Approved by Emi on 12 Dec 2026.

## Product

Barrio is a community app where long-term communities share a weekly event calendar. Members join or create communities and invite people, propose events (with permission levels by event type), RSVP, give post-event feedback, link events from Luma and other sites, and get suggestions based on what they like. It is used through a clean mobile-first UI in the Overtone style (dark, warm, editorial; nothing copied from Overtone), or through a member's own AI agent via an MCP server and API. Sign-in is Google or email and password. Onboarding asks one question per screen, with an optional step to paste in an answer from the person's own agent.

Communities can optionally charge a monthly membership fee later, with Barrio taking a cut. Payments are P2.

The first community is **Faro**, Emi's Crecimiento community (4,000+ people).

The full spec lives outside this repo on Emi's shared workspace (`barrio-full-spec.md`, sections 1 to 11, with mockups 00 to 22). Tickets reference spec sections by number.

## Product principle: IRL + online

Barrio supports digital events as well as in-person ones. The goal is more and better connections, both IRL and online. Plans can be presencial, online or híbrido (calls, podcasts or live sessions where people join as listeners or speakers), and online links are only shown to people who RSVP'd.

## Approved decisions (12 Dec 2026)

- **Ship P0a first, P0b later.** P0a is the core weekly loop; the rest of the spec's P0 follows in P0b (backlog in `docs/tickets/README.md`).
- **A small read-only MCP server is in P0.** One server for all communities, with the community chosen per call. Read tools only: list my communities, weekly feed, event detail, my RSVPs. No writes.
- **Local only.** No Vercel, no hosted Supabase, no Resend account. Development and tests run against local Supabase.
- **Repo:** `farosud/barrio`, private.
- **Fixed default permissions in P0.** No per-community permission matrix editing.
- **Feed cards show a reason line and no match percentage.**
- **P0a gets a simple "repeat weekly" option on events** for Faro's recurring plans. Full series stay in P1.
- **One MCP server** for all communities.
- **Requirements added 12 Dec 2026 (after the clickable prototype review):**
  - Profile nudges members to add X, GitHub and LinkedIn handles so we learn a bit more about them (ticket 004). Stored only; no scraping in P0a.
  - Proposing a plan has a max people field, accepts any link or no link at all, and lets the host choose "mandar a todos en Faro" or "scoutear gente a la que le copa esto" (ticket 006).
  - After the form, "planes recomendados para vos" shows idea cards based on who the member is and what they like, and "usar esta idea" prefills the form with scout as the suggested audience; scout shows about 5 suggested members with a one-line reason each (new ticket 012, rule-based v0; learned or social-informed matching is P1).
- **Decisions added 12 Dec 2026 (Emi):**
  - Ticket 012 (recommended plan ideas and scout) is in **P0**, placed in P0a after ticket 008.
  - Scout invites members **by default**; each member can opt out with the profile switch "que Barrio me sugiera para planes · activado" (ticket 004).
  - Each suggested-plan idea card shows a small image on top, related to the plan's theme.
- **Requests added 12 Dec 2026 (Emi):**
  - Onboarding gets a social links step ("¿dónde te encontramos?") for LinkedIn, X and optionally GitHub, accepting handles or URLs (ticket 004).
  - The onboarding agent prompt is rewritten to ask for a social and personality profile, forbids private info, and asks for archetypes and online preferences (ticket 004).
  - Events can be presencial, online or híbrido, with an RSVP-gated online link and a feed filter todos / presencial / online (tickets 006 and 008).
- **Process:** Claude Code on Emi's laptop, pstack workflow, small PRs tied to tickets, Emi approves every merge, nobody pushes to `main`.

## P0a scope

- Google and email/password sign-in, email verification, invite landing
- 9-screen onboarding plus the optional agent paste (regex personal-data stripping in P0a)
- Profile and interests, including optional social links and the scout suggestions switch (on by default)
- Faro as one invite-only community, invite links and codes
- Fixed default roles and the event permission matrix
- Proposing events from scratch ("crear sin link") or from any public event link (Luma, Meetup, Eventbrite, Partiful or another site), with a max people field, "repeat weekly" and an audience choice (everyone in Faro; the scout option arrives with ticket 012)
- Optional social links (X, GitHub, LinkedIn) on the profile, with a completion indicator and a feed nudge
- Approval queue
- RSVP and waitlist
- Weekly feed v0 with a reason line on every card
- Recommended plan ideas with theme images and scout matching with invite preview (ticket 012, after 008)
- Post-event feedback
- Email reminders and ICS
- Report and block
- Read-only MCP server

## Parked

Billing questions stay open until Emi decides, and don't block P0: whether Mercado Pago subscriptions can split the fee to the community owner, and which foreign company Stripe would need for USD.
