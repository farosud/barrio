-- Ticket 006: SQL mirror of lib/policy/matrix.ts's getEventPermission() and
-- requiresSafetyChecklist(), same shape as ticket 005's can_manage_role()
-- mirroring canManageRole() - the TypeScript module stays the single
-- source of truth (AGENTS.md), this is defense in depth so propose_event()
-- below can enforce the same outcome inside its security definer body
-- without trusting a client-supplied status. Keep this in lockstep with
-- lib/policy/matrix.ts - see lib/policy/matrix.test.ts and
-- supabase/tests/event_permission_test.sql.

create function public.event_permission_outcome(member_role public.member_role, event_type public.event_type)
returns text
language sql
immutable
as $$
  select case member_role
    when 'member' then
      case event_type
        when 'casual_meetup' then 'publish'
        when 'group_call' then 'publish'
        when 'podcast_live' then 'pending'
        when 'dinner' then 'pending'
        when 'workshop' then 'pending'
        when 'home' then 'none'
        when 'trip' then 'suggest'
        when 'paid' then 'suggest'
      end
    when 'trusted_host' then
      case event_type
        when 'home' then 'pending'
        when 'trip' then 'pending'
        when 'paid' then 'pending'
        else 'publish'
      end
    when 'organizer' then 'publish'
    when 'admin' then 'publish'
  end;
$$;

-- Home events and trips need the safety checklist for everyone who can
-- propose them, except an admin publishing a trip (spec 3.5: "Publish
-- now") - mirrors requiresSafetyChecklist() exactly.
create function public.requires_safety_checklist(member_role public.member_role, event_type public.event_type)
returns boolean
language sql
immutable
as $$
  select
    event_type in ('home', 'trip')
    and public.event_permission_outcome(member_role, event_type) in ('publish', 'pending')
    and not (member_role = 'admin' and event_type = 'trip');
$$;
