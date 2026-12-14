-- Security advisor (sec-01b): pin which SECURITY DEFINER functions members can call.
--
-- Every function below is a member-facing RPC, a function an RLS policy calls
-- as the signed-in role, or one of the five logged-out paths (also open to
-- members). Adding a function to this list means a signed-in user can call it
-- over /rest/v1/rpc, so it must check auth.uid() and the membership or role it
-- needs inside. Describe it in docs/tickets/sec-01-function-grants.md.
--
-- Not on the list, so they fail this test if exposed: trigger functions, the
-- job functions (service_role only) and internal helpers.
begin;
select plan(3);

select is(
  (select coalesce(array_agg(p.proname::text order by p.proname::text), '{}'::text[])
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prokind in ('f', 'p') and p.prosecdef
     and has_function_privilege('authenticated', p.oid, 'execute')),
  array[
    'accept_conduct',
    'add_event_cohost',
    'admin_list_communities',
    'admin_list_open_reports',
    'admin_search_users',
    'admin_suspend_community',
    'admin_suspend_user',
    'admin_unsuspend_community',
    'admin_unsuspend_user',
    'answer_going_confirmation',
    'attach_invite_to_wave',
    'block_user',
    'can_read_event_announcement',
    'cancel_account_deletion',
    'cancel_plan_cascade',
    'change_member_role',
    'check_in_by_token',
    'check_in_rsvp',
    'claim_waitlist_offer',
    'clear_no_show',
    'close_wave',
    'community_slug_available',
    'confirm_adult',
    'create_community',
    'create_invite',
    'create_organizer_invite',
    'create_scout_invites',
    'create_wave',
    'create_wave_invite',
    'deal_suggestions',
    'decide_approval',
    'decide_join_request',
    'event_announcements_remaining',
    'get_calendar_feed_events',
    'get_checkin_guest_list',
    'get_community_export_attendance',
    'get_community_export_feedback',
    'get_community_export_members',
    'get_community_landing',
    'get_event_attendees',
    'get_event_going_counts',
    'get_feedback_aggregate',
    'get_invite_preview',
    'get_monthly_invite_quota',
    'get_mutual_see_again',
    'get_my_blocks',
    'get_my_reliability_outcomes',
    'get_my_removals',
    'get_my_suspensions',
    'get_or_create_my_checkin_token',
    'get_panel_counts',
    'get_panel_history',
    'get_panel_members',
    'get_removed_members',
    'get_report_queue',
    'get_scout_signals',
    'get_suggestion_interest_counts',
    'get_suggestion_interest_for_host',
    'get_visible_social_links',
    'has_block_between',
    'is_calendar_feed_token_valid',
    'is_community_admin',
    'is_going_to_event',
    'is_member_of',
    'is_organizer_or_admin',
    'is_pending_deletion',
    'is_platform_staff',
    'join_public_community',
    'lift_suspension',
    'list_join_requests',
    'manages_event',
    'mark_no_show',
    'mark_notifications_read',
    'open_wave',
    'post_event_announcement',
    'propose_event',
    'redeem_invite',
    'reinstate_member',
    'remove_event_cohost',
    'remove_member',
    'replace_community_plan_ideas',
    'request_account_deletion',
    'request_event_help',
    'request_to_join',
    'reschedule_wave',
    'revoke_invite',
    'rotate_invite_link',
    'run_trusted_host_promotion',
    'save_push_subscription',
    'search_cohost_candidates',
    'set_community_purpose',
    'set_event_cover',
    'set_event_extras',
    'set_invite_limits_enabled',
    'set_join_question',
    'set_report_status',
    'set_rsvp',
    'set_trusted_host_promotion',
    'shares_community_with',
    'submit_feedback',
    'suspend_member',
    'sync_event_waitlist',
    'undo_check_in',
    'unsubscribe_via_token',
    'update_community_settings',
    'update_plan',
    'verify_agent_token',
    'wait_for_wave'
  ],
  'members can execute only these SECURITY DEFINER functions'
);

select is(
  (select count(*)::int
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prorettype = 'pg_catalog.trigger'::regtype
     and (has_function_privilege('anon', p.oid, 'execute')
          or has_function_privilege('authenticated', p.oid, 'execute'))),
  0,
  'no trigger function is executable by anon or members'
);

select is(
  (select count(*)::int
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'is_last_admin'
     and (has_function_privilege('anon', p.oid, 'execute')
          or has_function_privilege('authenticated', p.oid, 'execute'))),
  0,
  'is_last_admin is internal to the role-change functions'
);

select * from finish();
rollback;
