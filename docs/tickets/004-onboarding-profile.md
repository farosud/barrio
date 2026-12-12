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

## Out of scope

- Voice input (follow-up).
- Named-entity and small-model stripping passes (after P0a).
- Embeddings and learned ranking (P1).
- Agent connections screen (P1 for writes; the read-only MCP is ticket 011).

## Acceptance criteria

- A member can complete or skip onboarding and reach the weekly feed.
- Leaving mid-onboarding and coming back resumes at the saved screen.
- Emails, phones, URLs, DNI/CUIT and street addresses in a pasted answer are removed before saving, covered by tests with sample pastes.
- Every onboarding answer is editable from the profile.
- Private fields (agent summary, zones, availability) are not visible to other members.

## Spec references

- Section 3.2 (onboarding, questions, agent prompt), section 3.3 (profiles and interests), mockups 02, 03, 14.
