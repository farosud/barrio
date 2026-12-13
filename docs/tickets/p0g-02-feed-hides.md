# Ticket P0G-02 — "no me interesa" and "ocultar host"

**Status:** in review
**Branch:** `feat/feed-hides`
**Spec:** 3.7 feedback controls ("less of this, not interested, hide host; all reversible in perfil")

## Scope

- New owner-only table `feed_hides` (kind `event` or `host`) with plain RLS: read, insert and delete own rows. No functions.
- Event page (not for the host): "no me interesa" hides that plan; "ocultar planes de quien organiza" hides every plan by that host.
- The weekly feed skips hidden plans and hosts.
- `/profile/ocultos` lists everything hidden, each with "mostrar de nuevo". Linked from the profile.
- "Menos de esto" (down-weighting a type rather than hiding) isn't built yet; it needs ranking weights.

## Acceptance criteria

- `lib/feed/hides.test.ts` and `supabase/tests/feed_hides_test.sql`.
