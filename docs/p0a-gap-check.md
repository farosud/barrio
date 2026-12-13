# P0a gap check (13 Dec 2026, main 9156201)

Compared the P0a scope promised to Emi, the P0 row of spec section 10 and the screen table in spec section 2 with what is on `main`. Ticket 010 (email reminders, ICS, report and block) is still being built and is not on `main` yet.

## Built and on main

- Auth (email and password; Google behind env vars), invite landing: 003.
- Onboarding and profile, socials, agent paste, scout switch: 004.
- Faro seed, invites, roles: 005 (role changes work through SQL and services; no role-management screen, deferred by 005 and now covered by 023).
- Proposing events, weekly repeat, link import: 006. Approvals: 007.
- RSVP, waitlist, weekly feed with reason lines: 008. Feedback: 009.
- Plan ideas and scout: 012. Read-only MCP: 011.

## Missing or half-done

| Area | State on main | Ticket |
|---|---|---|
| Email reminders and calendar files (ICS) | Not on main; ticket 010 in progress | 010 |
| Report an event | Built: "reportar este plan" on the event page | done |
| Report a person, my reports | Not built (reports table supports `target_type`, UI only for events) | 016 (010 may add some) |
| Block a person | Schema and RLS only (`blocks`, `has_block_between`); no way to block from the UI, and feed and attendee hiding not verified | 014 |
| Code of conduct | Not built anywhere | 016 |
| Edit or cancel an event | Not built; 006 noted it as deferred. Hosts cannot fix or cancel a plan | 013 |
| Bottom tab bar | Rendered, but the tabs are buttons with no links; explorar is P1 | 015 |
| Mis planes próximos | Only "pasados" exists (009) | 015 |
| Notifications inbox and settings | `notifications` rows are written (scout) but there is no inbox screen | 021 (after 010) |
| Onboarding length | 5 screens, following Emi's demo, instead of the 9 in the spec | decision, no ticket |
| Google sign-in | Built but off until Emi provides OAuth credentials | decision |
| Add to calendar | Part of 010 | 010 |

P0b items from the spec that are P0 in the section 10 row (waves, QR check-in, push, reliability, basic admin) are ticketed as 017 to 026.
