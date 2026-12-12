# Ticket 012 — Recommended plan ideas and scout matching

**Status:** open, not scheduled (**P0b** recommended; see Recommendation)  
**Branch:** `ticket/012-plan-ideas-scout`  
**Depends on:** tickets 004, 006, 007, 008  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Recommendation

Mark this **P0b**, not P0a, and not P1. Reasons:

- P0a already ships the full weekly loop without it: a host can propose a plan and send it to everyone in Faro (ticket 006).
- It needs matching logic and enough member data (interests, availability, attendance history) to be worth running, which only exists after tickets 004, 008 and 009 have been used for a few weeks.
- Scouted invites are outbound messages to members, so they need the reminder and notification plumbing from ticket 010 and clear opt-out rules.
- Ship v0 with simple, explainable rules (below) in P0b. Learned ranking, embeddings and anything that reads members' X, GitHub or LinkedIn accounts stay in **P1**, with consent.

Emi decides the final bucket.

## Goal

Help hosts get a good plan started and the right people in the room: show ideas for plans a member could host, based on who they are and what they like, and let the host choose between sending a plan to everyone in the community or scouting a small group of members who would likely enjoy it.

## Scope

### Recommended plan ideas ("planes recomendados para vos")

- A section under the propose form with 4 to 6 idea cards. Each card has a title, a one-line description, a meta line (people, day, time, type), a reason line ("porque te gusta emprender"), the scout note ("scout: founders que hablaron de levantar ronda") and a "usar esta idea" button.
- Ideas come from a curated template list (written by us, in es-AR) ranked for the member by their interests, availability and zone, plus plans they attended. v0 has no model: tag overlap and simple scoring, so every reason line is true and explainable.
- Cards whose tag matches none of the member's interests may show with a neutral reason ("lo piden varios miembros de faro cerca de <zona>") only when that is true from real data; otherwise leave them out.
- "usar esta idea" prefills the propose form (title, type, day, time, capacity, place hint), switches to "crear sin link" and preselects the scout audience. The member can edit everything before sending.
- Ideas are suggestions only. Nothing is created or sent until the member submits the form, and the normal permission outcome from `lib/policy` applies (publish or pending approval).

### Scout matching

- Audience choice on the propose form: "mandar a todos en Faro" or "scoutear gente a la que le copa esto" (stored by ticket 006).
- For scout, show a preview of about 5 suggested members. Each row has the first name, a one-line reason ("fundó 2 startups · le gustan las cenas chicas") and a toggle to remove or re-add them. The preview says how many people will be invited ("invitamos a 4 personas").
- v0 matching is rule based over fields members chose to share: interests and event types they attended or liked, availability that fits the plan, past no-shows, and a cap on how many scouted invites a member receives per week.
- Only members who allow invites receive them. A member can turn scouted invites off in their profile at any time.
- Reasons only use information the member has made visible to that host. Private fields (agent summary, exact zone, availability detail) and social handles are never exposed in a reason line.
- Invitations are delivered through the existing notification path (ticket 010: email and in-app). The invitee sees the plan and the reason it was suggested to them, and RSVPs normally.
- If the plan needs approval, invites go out only after approval (ticket 007).
- The host sees counts (invited, going, declined), never other members' private data.

## Out of scope

- Learned ranking, embeddings and model-written ideas (P1).
- Reading or enriching anything from members' X, GitHub or LinkedIn accounts (P1, with consent).
- Paid plans and ticketing.
- Scout across communities.
- Agent (MCP) write tools for ideas or invites.

## Acceptance criteria

- The propose screen shows 4 to 6 idea cards in es-AR, each with a true reason line, built from the signed-in member's interests; changing interests changes the ideas.
- "usar esta idea" prefills the form, switches to "crear sin link" and preselects the scout audience; the member can edit and submit as usual.
- With scout selected, the preview shows about 5 members with a reason each; removing a member lowers the invite count; submitting stores only the remaining member ids.
- Members who turned scouted invites off never appear in a preview and never receive an invite; the weekly cap is enforced by tests.
- No reason line contains a private field or a social handle (test with fixtures).
- Invites for plans that need approval are not sent before approval.
- A plan sent to "todos en Faro" works exactly as before.

## Open questions for Emi

- P0b or P1? (see Recommendation)
- Default for scouted invites: opt-in for each member, or opt-out? (we recommend opt-out with a clear switch in the profile)
- Weekly cap per member: start at 2.

## Spec references

- Section 3.3 (profiles and interests), section 3.6 (events), section 3.8 (proposing), section 3.7 (suggestions, reasons). Source: Emi's request of 12 Dec 2026 and the clickable prototype (propose screen); the idea-card style takes inspiration from littlerooms.xyz, with no copied content.
