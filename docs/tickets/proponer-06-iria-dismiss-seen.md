# proponer 06 — iría, dismiss and seen on the ideas screen

- `POST /api/c/[slug]/suggestions/events` takes `{ events: [{ id, kind: seen|dismiss|iria_on|iria_off, reason? }] }` (≤50). It runs as the member under the existing own-row RLS, so there are no new SQL functions. `iria_on`/`iria_off` also add or remove the `suggestion_interest` row; iría needs a verified email (RLS).
- **iría**: an optimistic toggle with `aria-pressed`. The count line updates right away and rolls back with a toast if the save fails. Suggest-only cards say "listo, les llega a los organizadores".
- **✕**: the card leaves at once, with "deshacer" for 5 s. The dismiss is only sent after that window, so undo writes nothing. Leaving the page sends it with a beacon. Reason chips are deferred (the column is ready).
- **seen**: a plan card active for 600 ms is logged once per visit, batched every 2 s, and flushed with a beacon on pagehide. Seen cards rank behind fresh ones next time (existing dealer rule).
- e2e: dismiss + deshacer, iría on/off with saved responses. The overflow sweep gets a 150 s timeout (it visits ~20 screens at two widths).
