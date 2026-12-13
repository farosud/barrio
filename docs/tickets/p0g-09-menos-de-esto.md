# Ticket P0G-09 — "menos de esto"

**Status:** in review
**Branch:** `feat/menos-de-esto`
**Spec:** 3.7 feed controls ("no me interesa", "ocultar host", "menos de esto", all reversible in perfil)

## Scope

- Table `feed_less_types(user_id, event_type)`, owner-only RLS (migration 20261214000005). No functions, so the definer allowlist is unchanged.
- Ranking: `scoreEvent()` multiplies the score by `LESS_OF_TYPE_FACTOR` (0.5) for a type the member asked for less of. The plan is **never hidden**, only ranked lower; "no me interesa" and "ocultar planes de quien organiza" remain the hard hides.
- Event page: a "menos de esto" button next to the other two. Perfil > ocultos lists each type with "volver a lo normal".

## Acceptance criteria

- `lib/feed/ranking.test.ts`: the score of a less-type plan is halved, other types untouched, never zero.
- `supabase/tests/feed_less_types_test.sql`: own rows only, insert only for yourself, undo works.
