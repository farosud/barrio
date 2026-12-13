-- Security advisor: pin search_path on functions that had none
-- ("function_search_path_mutable").
--
-- Every body below only references schema-qualified objects (public.*,
-- auth.*) or pg_catalog built-ins, so an empty search_path is safe: nothing
-- resolves through the caller's search_path, and pg_temp can't shadow
-- anything. ALTER ... SET only changes the setting, not the body.

alter function public.can_manage_role(public.member_role, public.member_role) set search_path = '';
alter function public.generate_invite_code() set search_path = '';
alter function public.can_manage_invite(public.invites, uuid) set search_path = '';
alter function public.event_permission_outcome(public.member_role, public.event_type) set search_path = '';
alter function public.requires_safety_checklist(public.member_role, public.event_type) set search_path = '';
alter function public.scout_weekly_invite_cap() set search_path = '';
alter function public.availability_slot_for(timestamptz, text) set search_path = '';
alter function public.event_type_related_interests(public.event_type) set search_path = '';
alter function public.event_type_label(public.event_type) set search_path = '';
alter function public.build_scout_reason(text[], integer, boolean, public.event_type) set search_path = '';
alter function public.event_effective_end_at(uuid) set search_path = '';
alter function public.feedback_window_is_open(uuid) set search_path = '';
alter function public.no_show_mark_window(timestamptz, timestamptz) set search_path = '';
alter function public.reliability_window() set search_path = '';
alter function public.is_valid_slug_format(text) set search_path = '';
alter function public.is_reserved_slug(text) set search_path = '';
alter function public.checkin_window(timestamptz, timestamptz) set search_path = '';
alter function public.notification_preference_type(text) set search_path = '';
alter function public.event_announcement_daily_limit() set search_path = '';
alter function public.push_delivery_max_attempts() set search_path = '';
alter function public.push_payload_uuid(jsonb, text) set search_path = '';

-- pgTAP seed helpers (not exposed over the API, but flagged all the same).
alter function test_helpers.create_user(text) set search_path = '';
alter function test_helpers.create_community(text, text) set search_path = '';
alter function test_helpers.add_membership(uuid, uuid, public.member_role) set search_path = '';
alter procedure test_helpers.authenticate_as(uuid) set search_path = '';
alter procedure test_helpers.clear_authentication() set search_path = '';
