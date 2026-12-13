# Tickets

P0a tickets, in order. Ticket 012 (added 12 Dec 2026) is P0a and comes after 008:

| # | Ticket | Depends on |
|---|---|---|
| 001 | [Bootstrap, design tokens and CI](001-bootstrap.md) | 000 |
| 002 | [Schema, row level security and policy module](002-schema-policy.md) | 001 |
| 003 | [Auth and invite landing](003-auth.md) | 002 |
| 004 | [Onboarding and profile](004-onboarding-profile.md) | 003 |
| 005 | [Faro seed, invites, roles and fixed permissions](005-faro-roles.md) | 002, 003 |
| 006 | [Events, proposing, weekly repeat and link import](006-events-propose.md) | 004, 005 |
| 007 | [Approval queue](007-approval-queue.md) | 006 |
| 008 | [RSVP, waitlist and weekly feed v0](008-rsvp-feed.md) | 006, 007 |
| 012 | [Recommended plan ideas and scout matching](012-plan-ideas-scout.md) | 004, 006, 007, 008 (010 for invites) |
| 009 | [Post-event feedback](009-feedback.md) | 008 |
| 010 | [Email reminders, ICS and safety basics](010-reminders-ics.md) | 008, 009 |
| 011 | [Read-only MCP server](011-mcp-readonly.md) | 005, 008 |

Every ticket: one branch, one small PR, no merge by agents. Emi approves every merge.

## After P0a: P0b and P0a gaps

Added 13 Dec 2026 after the P0a gap check (see `docs/p0a-gap-check.md`). Ticket 010 (reminders, ICS and safety basics) is still in progress by another worker.

| # | Ticket | Kind | Depends on |
|---|---|---|---|
| 013 | [Edit and cancel a proposed event](013-event-edit-cancel.md) | P0a gap | 006, 007, 008 |
| 014 | [Block a person](014-block-people.md) | P0a gap | 002, 008 (check 010 first) |
| 015 | [Wire the bottom tabs and mis planes próximos](015-navigation-mis-planes.md) | P0a gap | 004, 008 |
| 016 | [Code of conduct, report a person, my reports](016-safety-conduct.md) | P0a gap | 010, 014 |
| 017 | [Create a community in 5 steps](017-create-community.md) | P0b | 003, 005 |
| 018 | [Waves and wave scheduling](018-waves.md) | P0b | 005, 017 |
| 019 | [Join requests](019-join-requests.md) | P0b | 003, 017 |
| 020 | [QR check-in and attendance](020-qr-check-in.md) | P0b | 008, 009 |
| 021 | [In-app notification inbox and settings](021-notification-inbox.md) | P0b | 008, 010, 012 |
| 022 | [Reliability score and no-show handling](022-reliability-score.md) | P0b | 009, 020 |
| 023 | [Organizer and admin panels: members and reports queue](023-organizer-panels.md) | P0b | 005, 010, 016 |
| 024 | [Web push notifications](024-web-push.md) | P0b | 010, 021 |
| 025 | [Host announcements to guests](025-host-announcements.md) | P0b | 008, 021 |
| 026 | [Automatic trusted-host promotion](026-trusted-host-promotion.md) | P0b backlog | 009, 022 |

Suggested order: first the P0a gaps 013, 014, 015 (parallel), then 016 after 010. Then P0b: 017 and 020 (parallel), 018 and 019 after 017, 021 after 010, 022 after 020, 023 after 016, 025 after 021, 024 after 021, 026 last.

Not ticketed, by decision: **custom roles**. Emi chose fixed roles (member, trusted host, organizer, admin), so custom roles are dropped. Payments stay P2.
