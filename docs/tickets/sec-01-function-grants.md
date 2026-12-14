# Ticket SEC-01 — Supabase security advisor: SECURITY DEFINER function grants

**Status:** in review (three PRs, 13 Dec 2026)
**Found by:** the Supabase security advisor on the Vercel preview project (`mqkozqheckdstqekhuhl`)
**Follows:** PR #32 (job-only functions locked to `service_role`, search_path pinned)

## Problem

Supabase's default privileges grant `EXECUTE` on every new `public` function to `anon` and `authenticated`, and Postgres adds `PUBLIC` on top. A `SECURITY DEFINER` function runs with its owner's rights, so each one is an API endpoint (`/rest/v1/rpc/<name>`) that anyone holding the public anon key could call unless it checks who is calling. The advisor flagged 50 functions for `anon` and 80 for `authenticated`.

## Rules used to decide

1. **anon** may call a definer function only if the app calls it with no session. Checked every `.rpc(` call in `app/` and `lib/`; `lib/mcp/auth.ts` uses an anon client; every RLS policy is `to authenticated`, so anon never evaluates policy helpers.
2. **authenticated** keeps a function only if members call it as an RPC (the app, the panel pages), RLS policies call it as the signed-in role, or it is a tested member-facing RPC that checks `auth.uid()` inside.
3. Trigger functions need no grant (Postgres checks `EXECUTE` when the trigger is created, not when it fires). Functions read only by other definer functions run as the owner and need no grant.
4. Job-only functions stay `service_role` only (PR #32).

## Result

| | before | after |
|---|---|---|
| definer functions `anon` can execute | 50 | 5 |
| definer functions `authenticated` can execute | 81 | 79 |
| definer functions with the `PUBLIC` default | 43 | 0 |

(The advisor counts 80 for authenticated; the catalog query counts one more.)

## Per function

### anon and members (5) — needed before a session exists

| Function | Used by | Why |
|---|---|---|
| `get_calendar_feed_events` | app/calendar/[token]/route | ICS feed route; same secret token; returns only that member's own going/maybe plans |
| `get_invite_preview` | app/invite/[code]/page.tsx | invite page for a logged-out visitor (`app/invite/[code]`); returns only validity + community name/slug for a code you already hold |
| `is_calendar_feed_token_valid` | app/calendar/[token]/route | ICS feed route (`app/calendar/[token]`); calendar apps send no cookie; needs the secret token hash |
| `unsubscribe_via_token` | app/unsubscribe/route | email unsubscribe link (`app/unsubscribe`); needs an HMAC token that only the emailed link carries |
| `verify_agent_token` | mcp/auth | MCP server (`lib/mcp/auth.ts`) uses an anon client before it knows the user; needs a valid hashed agent token |

### Members only: RLS policy helpers (8) — kept on purpose

These are called by row level security policies as the signed-in role, so `authenticated` must be able to execute them. They take a user id argument, so a member can use them to ask "is user X in community Y"; user ids are unguessable uuids, so this is a low risk. Real fix, tracked as a follow-up: move them to a schema the API does not expose.

| Function | Used by | Why kept |
|---|---|---|
| `can_read_event_announcement` | 1 policy | RLS evaluates it as `authenticated` |
| `has_block_between` | 2 policies | RLS evaluates it as `authenticated` |
| `is_community_admin` | 2 policies | RLS evaluates it as `authenticated` |
| `is_going_to_event` | 1 policy | RLS evaluates it as `authenticated` |
| `is_member_of` | 6 policies | RLS evaluates it as `authenticated` |
| `is_pending_deletion` | 1 policy (`profiles`), plus `get_event_attendees`/`get_checkin_guest_list`/`get_mutual_see_again`/`get_panel_members` directly | RLS evaluates it as `authenticated`; account deletion (P0G-11) |
| `is_organizer_or_admin` | 6 policies | RLS evaluates it as `authenticated` |
| `manages_event` | 6 policies, app/c/[slug]/events/[eventId]/page.tsx | RLS evaluates it as `authenticated` |
| `shares_community_with` | 1 policy | RLS evaluates it as `authenticated` |

### Members only: RPCs the app calls (64)

anon and PUBLIC revoked; members keep it. Every one checks the caller inside: 61 call `auth.uid()` directly, the other 3 go through `wave_for_admin`, which does.

| Function | Called from | Check inside |
|---|---|---|
| `add_event_cohost` | events/cohosts | checks `auth.uid()` (and the role/membership it needs) inside |
| `accept_conduct` | safety/conduct-actions | checks `auth.uid()` (and the role/membership it needs) inside |
| `answer_going_confirmation` | waitlist (P0G-14) | checks `auth.uid()` owns the prompt inside |
| `attach_invite_to_wave` | waves | checks admin of the wave's community inside (`wave_for_admin` uses `auth.uid()`) |
| `block_user` | safety/blocks, safety/reports | checks `auth.uid()` (and the role/membership it needs) inside |
| `cancel_account_deletion` | account (profile "cancelar eliminación", and the sign-in auto-restore path) | checks `auth.uid()` inside; idempotent |
| `cancel_plan_cascade` | events | checks `auth.uid()` (and the role/membership it needs) inside |
| `change_member_role` | communities/roles | checks `auth.uid()` (and the role/membership it needs) inside |
| `check_in_by_token` | checkin | checks `auth.uid()` (and the role/membership it needs) inside |
| `check_in_rsvp` | checkin | checks `auth.uid()` (and the role/membership it needs) inside |
| `claim_waitlist_offer` | waitlist (P0G-14) | checks `auth.uid()` owns the offer inside, and that it is still pending and unexpired |
| `clear_no_show` | reliability | checks `auth.uid()` (and the role/membership it needs) inside |
| `close_wave` | waves | checks admin of the wave's community inside (`wave_for_admin` uses `auth.uid()`) |
| `community_slug_available` | communities/create-community | checks `auth.uid()` (and the role/membership it needs) inside |
| `create_community` | communities/create-community | checks `auth.uid()` (and the role/membership it needs) inside |
| `create_invite` | invites | checks `auth.uid()` (and the role/membership it needs) inside |
| `create_scout_invites` | scout | checks `auth.uid()` (and the role/membership it needs) inside |
| `create_wave` | waves | checks `auth.uid()` (and the role/membership it needs) inside |
| `create_wave_invite` | waves | checks `auth.uid()` (and the role/membership it needs) inside |
| `decide_approval` | approvals | checks `auth.uid()` (and the role/membership it needs) inside |
| `decide_join_request` | communities/join | checks `auth.uid()` (and the role/membership it needs) inside |
| `event_announcements_remaining` | announcements | checks `auth.uid()` (and the role/membership it needs) inside |
| `get_checkin_guest_list` | checkin | checks `auth.uid()` (and the role/membership it needs) inside |
| `get_community_export_attendance` | communities/csv, panel export route | checks `is_community_admin()` inside |
| `get_community_export_feedback` | communities/csv, panel export route | checks `is_community_admin()` inside; never selects the feedback author (ticket 009's anonymity rule) |
| `get_community_export_members` | communities/csv, panel export route | checks `is_community_admin()` inside |
| `get_community_landing` | communities/join | checks `auth.uid()` (and the role/membership it needs) inside |
| `get_event_attendees` | feedback | checks `auth.uid()` (and the role/membership it needs) inside |
| `get_event_going_counts` | rsvp | checks `auth.uid()` (and the role/membership it needs) inside |
| `get_feedback_aggregate` | feedback | checks `auth.uid()` (and the role/membership it needs) inside |
| `get_monthly_invite_quota` | invites | checks `auth.uid()` and membership of the community inside (P0 gap, invite limits) |
| `get_mutual_see_again` | feedback | checks `auth.uid()` (and the role/membership it needs) inside |
| `get_my_blocks` | safety/blocks | checks `auth.uid()` (and the role/membership it needs) inside |
| `get_my_reliability_outcomes` | reliability | checks `auth.uid()` (and the role/membership it needs) inside |
| `get_my_removals` | panel/service | returns only the caller's own removals (`auth.uid()`), so the join page can explain why they cannot join |
| `get_my_suspensions` | panel/service | checks `auth.uid()` (and the role/membership it needs) inside |
| `get_or_create_my_checkin_token` | checkin | checks `auth.uid()` (and the role/membership it needs) inside |
| `get_panel_counts` | panel/service | checks `auth.uid()` (and the role/membership it needs) inside |
| `get_panel_history` | panel/service | checks `auth.uid()` (and the role/membership it needs) inside |
| `get_panel_members` | panel/service | checks `auth.uid()` (and the role/membership it needs) inside |
| `get_removed_members` | panel/service | checks `auth.uid()` (and the role/membership it needs) inside |
| `get_report_queue` | panel/service | checks `auth.uid()` (and the role/membership it needs) inside |
| `get_scout_signals` | scout | checks `auth.uid()` (and the role/membership it needs) inside |
| `join_public_community` | communities/create-community, communities/join | checks `auth.uid()` (and the role/membership it needs) inside |
| `lift_suspension` | panel/service | checks `auth.uid()` (and the role/membership it needs) inside |
| `list_join_requests` | communities/join | checks `auth.uid()` (and the role/membership it needs) inside |
| `mark_no_show` | reliability | checks `auth.uid()` (and the role/membership it needs) inside |
| `mark_notifications_read` | notifications/inbox-service | checks `auth.uid()` (and the role/membership it needs) inside |
| `open_wave` | waves | checks `auth.uid()` (and the role/membership it needs) inside |
| `post_event_announcement` | announcements | checks `auth.uid()` (and the role/membership it needs) inside |
| `propose_event` | events | checks `auth.uid()` (and the role/membership it needs) inside |
| `redeem_invite` | auth, waves/actions | checks `auth.uid()` (and the role/membership it needs) inside |
| `remove_event_cohost` | events/cohosts | checks `auth.uid()` (and the role/membership it needs) inside |
| `reinstate_member` | panel/service | checks `auth.uid()` (and the role/membership it needs) inside |
| `remove_member` | panel/service | checks `auth.uid()` (and the role/membership it needs) inside |
| `request_account_deletion` | account (profile "eliminar mi cuenta") | checks `auth.uid()` inside; idempotent |
| `request_to_join` | communities/join | checks `auth.uid()` (and the role/membership it needs) inside |
| `reschedule_wave` | waves | checks admin of the wave's community inside (`wave_for_admin` uses `auth.uid()`) |
| `revoke_invite` | invites | checks `auth.uid()` (and the role/membership it needs) inside |
| `rotate_invite_link` | invites | checks `auth.uid()` (and the role/membership it needs) inside |
| `run_trusted_host_promotion` | panel | checks `auth.uid()` (and the role/membership it needs) inside |
| `save_push_subscription` | push/subscriptions | checks `auth.uid()` (and the role/membership it needs) inside |
| `search_cohost_candidates` | events/cohosts | checks `auth.uid()` (and the role/membership it needs) inside |
| `set_join_question` | communities/join | checks `auth.uid()` (and the role/membership it needs) inside |
| `set_report_status` | panel/service | checks `auth.uid()` (and the role/membership it needs) inside |
| `set_event_cover` | events/cover | checks `auth.uid()`, `manages_event()`, an open event, and that the file exists under this event's own folder |
| `set_event_extras` | events/extras | checks `auth.uid()` and `manages_event()` inside |
| `set_community_purpose` | suggestions/community-purpose, panel ajustes | checks `auth.uid()` and `is_community_admin()` inside (proponer 08, community ideas) |
| `replace_community_plan_ideas` | suggestions/community-purpose, panel ajustes | checks `auth.uid()` and `is_community_admin()` inside; the table checks validate every idea (proponer 08) |
| `set_invite_limits_enabled` | panel/service | checks `auth.uid()` and `is_community_admin()` inside (P0 gap, invite limits) |
| `set_rsvp` | rsvp | checks `auth.uid()` (and the role/membership it needs) inside |
| `set_trusted_host_promotion` | panel/service | checks `auth.uid()` (and the role/membership it needs) inside |
| `request_event_help` | in-event help (P0G-15), plan page "necesito ayuda" | checks membership, a going RSVP, an in-person plan and the check-in window inside; only writes notices for the plan's managers |
| `submit_feedback` | feedback | checks `auth.uid()` (and the role/membership it needs) inside |
| `suspend_member` | panel/service | checks `auth.uid()` (and the role/membership it needs) inside |
| `sync_event_waitlist` | waitlist (P0G-14), event detail page's on-demand freshness check | checks membership in the plan's own community inside - resolves only objective queue state, nothing private |
| `undo_check_in` | checkin | checks `auth.uid()` (and the role/membership it needs) inside |
| `update_community_settings` | panel/service | checks `auth.uid()` (and the role/membership it needs) inside |
| `update_plan` | events | checks `auth.uid()` (and the role/membership it needs) inside |
| `wait_for_wave` | auth, waves | checks `auth.uid()` (and the role/membership it needs) inside |

### Members only: tested RPCs with no UI yet (2) — kept on purpose

| Function | Why kept |
|---|---|
| `create_organizer_invite` | member-facing by design, checks `auth.uid()` (and the role/membership it needs) inside; pgTAP calls it as a member; no screen uses it yet (ticket 017 / the profile social links). Revoke it if it is still unused when the feature is dropped. |
| `get_visible_social_links` | member-facing by design, checks `auth.uid()` (and the role/membership it needs) inside; pgTAP calls it as a member; no screen uses it yet (ticket 017 / the profile social links). Revoke it if it is still unused when the feature is dropped. |

### Revoked from members too (5)

| Function | Why |
|---|---|
| `block_removed_member_rejoin` | trigger function; nobody needs EXECUTE |
| `handle_new_auth_user` | trigger function; nobody needs EXECUTE |
| `is_last_admin` | read only by other definer functions; as an RPC it was a user-id oracle |
| `reports_resolve_community` | trigger function; nobody needs EXECUTE |
| `sync_scout_invite_visibility` | trigger function; nobody needs EXECUTE |

### Not exposed at all: service_role only (21)

Internal helpers and the background jobs; already revoked from `public`, `anon`, `authenticated`, and the catalog test keeps it that way.

`_apply_rsvp`, `_scout_signal_row`, `claim_push_delivery`, `complete_push_delivery`, `count_monthly_invite_joins`, `enqueue_due_reminders`, `get_pending_notification_emails`, `get_pending_push_deliveries`, `hard_delete_due_accounts`, `invite_wave_reason`, `mark_due_no_shows`, `open_due_waves`, `open_wave_with_opener`, `promote_trusted_hosts`, `promote_trusted_hosts_for`, `push_can_read_event`, `recent_no_show_tier`, `release_member_rsvps`, `reliability_outcomes`, `report_is_admin_only`, `report_subject_user`, `run_waitlist_cron`, `trusted_host_eligible`, `trusted_host_stats`, `wave_for_admin`.

`_apply_rsvp` (P0G-14) is the shared RSVP state machine `set_rsvp()` and `claim_waitlist_offer()` both call internally - never exposed on its own, since it takes the caller's id as a plain argument rather than reading `auth.uid()` itself. `run_waitlist_cron` (P0G-14) is also explicitly granted to `service_role` (the hourly job), unlike the rest of this list which has no grant at all.

## What is left in the advisor, and why

- `anon_security_definer_function_executable`: 5, the five logged-out paths above.
- `authenticated_security_definer_function_executable`: 79. Each is a function members legitimately call (or RLS calls for them). The warning cannot reach zero without moving the RLS helpers to a private schema (follow-up) and turning member RPCs into `SECURITY INVOKER`, which would weaken the checks they do for members.
- `auth_leaked_password_protection`: **skipped on purpose**. It is a Supabase Pro feature and we do not spend money; revisit if the project moves to Pro.

## Guard against regressions

- `supabase/tests/security_grants_anon_test.sql` lists the five anon-callable definer functions, and fails if a sixth appears, if any definer function keeps the `PUBLIC` default, or if one has no fixed `search_path`.
- `supabase/tests/security_grants_members_test.sql` lists every definer function `authenticated` can call and fails on any addition, plus checks that no trigger function is executable by members.

When you add a new SECURITY DEFINER function: end its migration with `revoke execute on function ... from public, anon;`, and if members should call it, add its name to the list in the members test and a row in this table.

## Push deliveries table (sec-01c)

`notification_push_deliveries` is service role only **on purpose**: only the push job (service role, which bypasses RLS) reads and writes it. RLS is on, anon and authenticated have no table privileges, and an explicit deny-all policy states the intent (and clears the advisor's "RLS enabled, no policy" finding). See the migration comment and `supabase/tests/push_deliveries_service_only_test.sql`.
