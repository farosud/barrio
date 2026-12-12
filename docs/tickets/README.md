# Tickets

P0a tickets 001 to 011, in order. Ticket 012 is a proposal, recommended for P0b:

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
| 009 | [Post-event feedback](009-feedback.md) | 008 |
| 010 | [Email reminders, ICS and safety basics](010-reminders-ics.md) | 008, 009 |
| 011 | [Read-only MCP server](011-mcp-readonly.md) | 005, 008 |
| 012 | [Recommended plan ideas and scout matching](012-plan-ideas-scout.md) (P0b recommended, not yet scheduled) | 004, 006, 007, 008 |

Every ticket: one branch, one small PR, no merge by agents. Emi approves every merge.

## P0b backlog (later)

- Create community (5 steps)
- Waves and wave scheduling
- Join requests
- QR check-in (in-app QR, host scanner, manual check-in)
- Web push notifications
- Reliability score and no-show handling
- Host announcements to guests
- Custom roles
- Basic platform and community admin
- Automatic trusted-host promotion
- Account deletion flow, TOTP 2FA
- Voice input in onboarding; model-based personal-data stripping
