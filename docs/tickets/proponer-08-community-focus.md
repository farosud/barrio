# proponer 08 — plan ideas written for the community from its purpose

Emi (14 Dec, evening): "as the creator of the community, I want to describe what my community does, what are their goals, and then the plans that are suggested have to be about that." Then, on the first version (fixed categories): "we don't need to put communities into a few categories. we can use the text, to send it as context to the ai when creating plans, and be more specific not so generic."

## What
- **Purpose text.** `communities.purpose` (up to 600 characters). Admins write it in panel > ajustes, section "de qué va la comunidad". `set_community_purpose()` is admin-only and audited.
- **Ideas written by a model.** Saving the purpose makes one model call (`lib/suggestions/idea-generator.ts`: OpenRouter when `OPENROUTER_API_KEY` is set, else the Anthropic API; Claude Opus 5.5 unless `PLAN_IDEAS_MODEL` says otherwise) that gets the community's name, city and purpose and returns 24 plan ideas as structured output. No categories or themes: the text itself is the context.
- **Stored, not generated per view.** The ideas go to `community_plan_ideas` through `replace_community_plan_ideas()` (admin-only, audited). Members read them under RLS. Cost is one call per save.
- **Deck.** When a community has at least 6 ideas, the proponer deck deals only those, paired with venues by kind of place as before (`getDeckTemplates()` in `community-purpose.ts`). Otherwise it deals the general ideas, exactly as before.
- **Reason line.** A community idea says `pensada para lo que hace <comunidad>` unless a personal signal applies. Never a score.
- **Settings screen.** After saving, it shows how many ideas were written and the first six titles. Saving again writes a new set.

## Safety
- The purpose is untrusted text. It goes to the model inside tags, with an instruction to treat it as a description only.
- Everything the model returns is untrusted too. `cleanIdeas()` keeps only ideas that fit a fixed shape: five allowed plan types (no homes, trips or paid plans), the ten venue categories, a weekday and "HH:MM" time, clamped capacity, plain lower-case text with markup, links and control characters removed, length limits. Location and id are derived in code. The table's checks enforce the same shape again in SQL.
- The prompt rules out real people, companies and venues, prices, links, and politics, religion, health, sexuality, gambling and unsafe plans.
- Members still go through the normal propose flow and permissions to turn an idea into a plan.

## Rollout
- Needs `OPENROUTER_API_KEY` (or `ANTHROPIC_API_KEY`) on the server that saves the purpose. Without it the text is saved, the screen says no model is connected, and the deck keeps the general ideas. `PLAN_IDEAS=off` turns it off even with a key.
- The reads fail soft, so a database without the new column or table keeps working with the general deck.
- Migration `20261214260001_community_purpose.sql` has to be applied to the preview database (`mqkozqheckdstqekhuhl`).

## Defaults Emi can flip
- Community ideas replace the general ones; they are not mixed (`deckTemplates()`).
- 24 ideas per save, at least 6 to switch the deck (`COMMUNITY_IDEAS`).
- The purpose is only set in panel > ajustes, not yet asked in the create-community wizard.
- There is no per-idea editing or removing by the admin yet.

## Not in this PR
- Asking for the purpose in the create-community wizard.
- Letting admins edit, remove or pin single ideas.
- Using the purpose in the weekly feed ranking.
- A server-side refusal fallback for the model call: a declined request is treated as a failed generation and the admin can save again.
