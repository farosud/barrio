# Ticket 004 — Onboarding and profile

**Status:** open  
**Branch:** `ticket/004-onboarding-profile`  
**Depends on:** ticket 003  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Collect what Barrio needs to recommend plans, one question per screen, with an optional paste from the member's own agent, and let members edit every answer later.

## Scope

- The 9 onboarding questions from spec section 3.2, one per screen, with chips or short input, visible back and skip, progress bar. Answers save on every screen and resume.
- Screen 8: optional agent prompt step (mockup 03). Copy the prompt, paste the answer, review the summary before saving. Truncate at 4,000 characters.
- P0a personal-data stripping: regex pass for emails, phones, URLs, DNI/CUIT patterns and street addresses, and show what was removed ("sacamos 2 datos personales"). The raw paste is never stored, only the stripped summary.
- Review card ("esto entendimos de vos") with editable chips.
- Profile in vos > perfil: display name, bio, interests (starter taxonomy), goals, availability grid, zones, privacy toggles (mockup 14).
- **Social links nudge** ("sumá tus redes para que te conozcamos mejor"): optional X/Twitter, GitHub and LinkedIn handles on the profile.
  - Fields accept a bare handle, an @handle or a profile URL, and are normalised on save (strip URL prefix and "@").
  - A profile completion indicator ("perfil completo al 67%") counts interests, city, availability and the three handles (6 items).
  - Saved handles show as chips with a small mark (X, GH, in) on the profile.
  - A dismissible light nudge card shows in the weekly feed until all three handles are added (dismissal lasts the session in the prototype; persist it per member in the app).
  - Handles are optional and private by default. They are not shown to other members unless the member turns on a privacy toggle for them.
  - In P0a we only store the handles. We do not fetch or scrape the linked accounts; any enrichment from them is a P1 decision that needs explicit consent and is out of scope here.

## Out of scope

- Voice input (follow-up).
- Named-entity and small-model stripping passes (after P0a).
- Embeddings and learned ranking (P1).
- Agent connections screen (P1 for writes; the read-only MCP is ticket 011).
- Reading or enriching anything from the linked X, GitHub or LinkedIn accounts (P1, with consent).

## Acceptance criteria

- A member can complete or skip onboarding and reach the weekly feed.
- Leaving mid-onboarding and coming back resumes at the saved screen.
- Emails, phones, URLs, DNI/CUIT and street addresses in a pasted answer are removed before saving, covered by tests with sample pastes.
- Every onboarding answer is editable from the profile.
- **Scout suggestions switch:** "que Barrio me sugiera para planes · activado" on the profile. It is **on by default** (members are invited to scouted plans unless they opt out) and can be turned off at any time. The switch is stored per member and read by ticket 012.
- Private fields (agent summary, zones, availability) are not visible to other members.
- A member can add, edit and remove X, GitHub and LinkedIn handles from the profile; the completion indicator updates on save; handles show as chips.
- The feed nudge appears while fewer than three handles are saved and can be dismissed.
- Social handles are never visible to other members unless the member allows it.
- A new member's scout switch is on; turning it off is saved and survives reload, and that member is then excluded from scout previews and invites (with ticket 012).

## Spec references

- Section 3.2 (onboarding, questions, agent prompt), section 3.3 (profiles and interests), mockups 02, 03, 14. Social links nudge: clickable prototype (Emi review, 12 Dec 2026), not part of the spec mockups.
