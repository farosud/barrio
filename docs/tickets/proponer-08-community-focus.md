# proponer 08 — the community's purpose steers the ideas

Emi (14 Dec, evening): "as the creator of the community, I want to describe what my community does, what are their goals, and then the plans that are suggested have to be about that. Faro is a community for growing the AI and crypto projects working in Argentina, supporting entrepreneurs."

## What
- **Purpose text.** `communities.purpose` (up to 600 characters). Admins write it in panel > ajustes, section "de qué va la comunidad". `set_community_purpose()` is admin-only, audited (`settings_update`) and on the definer allowlist. Members read it through the existing own-communities policy.
- **Focus themes.** `lib/suggestions/community-focus.ts` matches the text against a fixed list of 11 themes (ia, cripto, emprender, tecnología, inversión, deporte, aire libre, comida y vino, cultura, juegos, conocer gente) with Spanish and English keywords. Rule-based, no model. The text is untrusted: only a theme id can come out of it. Politics, religion and health are left out.
- **Deck.** Every idea has `themes`. When the community has a focus that at least one idea matches, the deck deals **only** on-focus ideas. With no purpose, or a text with no known theme, the deck is the same general deck as before.
- **New ideas.** 17 focus-only ideas (`FOCUS_IDEAS` in `templates.ts`): 13 about ai, crypto, founders, tech and investing, plus 4 so every theme has at least three. A community without a focus never sees them.
- **Reason line.** A card with no personal-interest reason says `va con el foco de <comunidad>: <tema>`. Still a true reason, never a score.
- **Settings screen.** After saving, the section lists the themes it recognised, or says that none was recognised and the ideas stay general.

## Rollout
- The purpose is read in its own query that fails soft, so a database without the column keeps working with the general deck.
- Migration `20261214260001_community_purpose.sql` must be applied to the preview database (`mqkozqheckdstqekhuhl`) before the setting can be saved there. Needs Emi's OK.
- Then Emi writes Faro's purpose in panel > ajustes.

## Defaults Emi can flip
- Strict focus: off-focus ideas are dropped, not just ranked lower (`templatesForFocus` in `deal.ts`).
- The purpose is only set in panel > ajustes, not yet asked in the create-community wizard.
- Themes are detected from the text; there is no manual theme picker.

## Not in this PR
- Asking for the purpose in the create-community wizard.
- Using the purpose in the weekly feed ranking or in plan approval.
- Model-written ideas from the purpose text (the `PlanCopyGenerator` interface is where that would go).
