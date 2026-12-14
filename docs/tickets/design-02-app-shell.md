# Ticket design-02 — App shell, fixed tab bar, page header, 480px column

**Status:** in review. Branch `ticket/design-02-app-shell`. Follows design-01 (#80).
**Why:** the redesign plan's root causes R1-R5 and the three usability testers' top findings (ux-1214 member/admin/host reports): the bottom bar wasn't pinned, the feed header was a stack of underlined links, there was no back button anywhere, the switcher was a row of chips, panel tabs wrapped, and native radios/checkboxes in ajustes.

## Decisions applied (Emi's defaults via the design plan)

- Tabs: semana · planes · proponer (center) · vos. No "explorar" until search ships (P1).
- Panel and approvals live under vos, with a dot on vos when plans wait for approval.
- No mono uppercase eyebrow labels.

## What changed

- **Fixed bottom tab bar** (`components/ui/bottom-tab-bar.tsx`): position fixed, safe-area padding, blur, icons, 4 tabs, proponer as the center action, its own spacer so content scrolls clear. `MemberTabBar` also passes pending approvals (`lib/approvals/pending-count.ts`, RLS-scoped, 0 queries for non-approvers beyond the membership read).
- **Phone-width column**: `app/layout.tsx` wraps every screen in a centered 480px column (desktop no longer stretches).
- **Back button + page header** (`components/ui/page-header.tsx`, `back-button.tsx`): every screen below a tab gets a round back arrow (history back when coming from inside barrio, otherwise a sensible parent). Plan detail and its sub-screens, queue, solicitudes, tandas, invites, panel, avisos, profile sub-pages, ayuda, conducta, member profile.
- **Community switcher is a bottom sheet** (mockup 08): "faro ▾" pill on the feed opens a native `<dialog>` with the member's communities, "unirme" with an invite code and "+ crear comunidad". Removed the chip strip from every other page.
- **Feed header**: the column of underlined links (tu perfil, invitar gente, panel, mis planes · pasados, solicitudes, tandas) is gone; the header is title + bell + avatar ("tu perfil"). Those tools moved to vos.
- **vos > tu comunidad** (`components/communities/community-links.tsx`): panel, para aprobar (with count), solicitudes, tandas (admins), invitar gente.
- **SegmentedControl** for próximos/pasados and the panel sections. The panel switch now scrolls horizontally instead of wrapping and includes aprobar, solicitudes and tandas.
- **Radios and checkboxes**: global 22px custom controls (white when checked) instead of browser defaults (ajustes, sign-up, reportes).
- Queue type filters scroll in one row instead of four.
- Event type / location / capacity on the feed and plan page are `Badge`s, not tappable-looking chips.
- Screen padding 22px, titles on the spec type scale (`text-title-1/2`).
- Fix: `getMemberCommunities(supabase, userId)` can scope to the caller's own memberships; organizers and admins can read every membership in their community, so the role in the result could be another member's.

## Tests

- Unit: tab bar has 4 links, is fixed, no explorar, pending-approvals dot and name.
- e2e: navigation spec asserts four tabs, no explorar, and the bar stays in view after scrolling; "mis planes" → "planes" (exact). create-community opens the switcher sheet before "crear comunidad" and to check the new community is listed.
