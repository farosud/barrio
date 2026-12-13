-- Ticket 021: the in-app inbox (/avisos) - per-type "show in my inbox"
-- preference, the inbox read functions, and the only write a member can
-- make on their own notices (mark as read).
--
-- Nothing here changes who writes notifications: still only the security
-- definer producers (set_rsvp, enqueue_due_reminders, update_plan,
-- cancel_plan_cascade, create_scout_invites, decide_approval). There is
-- still no insert/update/delete policy on public.notifications - a client
-- can read its own rows and call mark_notifications_read(), nothing else.

-- In-app preference, next to ticket 010's email one. Same "a missing row
-- means on" rule. The producers are many SQL functions (some owned by
-- ticket 027), so this is applied at READ time by get_inbox_notifications()
-- below instead of teaching every producer to skip the insert: the notice
-- row always exists, the member just chose not to see that kind.
alter table public.notification_preferences
  add column if not exists in_app_enabled boolean not null default true;

-- Three more preference types, in-app only: scout invites (ticket 012) and
-- the decision on a plan the member proposed ('plan_decision' covers
-- plan_approved, plan_declined and plan_changes_requested, the same way
-- 'reminder' covers reminder_24h and reminder_2h). Ticket 010's five stay
-- valid. unsubscribe_via_token() keeps its own five-type list on purpose:
-- no email exists for the new three.
alter table public.notification_preferences
  drop constraint if exists notification_preferences_type_check;

alter table public.notification_preferences
  add constraint notification_preferences_type_check
    check (type in (
      'reminder', 'rsvp_confirmation', 'event_changed', 'event_cancelled', 'feedback_request',
      'scout_invite', 'plan_decision'
    ));

-- notifications.type -> notification_preferences.type. Mirrored in
-- TypeScript by inAppPreferenceTypeFor() (lib/notifications/types.ts). A
-- kind with no preference of its own maps to itself, matches no preference
-- row, and so is always shown.
create or replace function public.notification_preference_type(p_type text)
returns text
language sql
immutable
as $$
  select case
    when p_type in ('reminder_24h', 'reminder_2h') then 'reminder'
    when p_type in ('plan_approved', 'plan_declined', 'plan_changes_requested') then 'plan_decision'
    else p_type
  end;
$$;

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

-- The inbox: the caller's own notices, newest first, minus
--   1. kinds they switched off (in_app_enabled = false), and
--   2. a scout_invite whose invite is not 'visible' to them. The notice row
--      is written when the host stores the invite list, which can be before
--      the plan is approved (invite still 'pending') - and the invite is
--      'revoked' if the plan is declined, cancelled or the host blocks them.
--      In both cases the member must not learn about the plan from here.
-- p_limit null means no limit (what the unread count and mark-all use).
--
-- Security invoker: RLS already limits every table read here to the
-- caller's own rows. The explicit user_id = auth.uid() filters are kept
-- anyway because mark_notifications_read() (security definer, RLS bypassed)
-- reads through this function too.
create or replace function public.get_inbox_notifications(p_limit integer default 50)
returns table (
  id uuid,
  type text,
  payload jsonb,
  read_at timestamptz,
  created_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select n.id, n.type, n.payload, n.read_at, n.created_at
  from public.notifications n
  where n.user_id = auth.uid()
    and not exists (
      select 1
      from public.notification_preferences p
      where p.user_id = n.user_id
        and p.type = public.notification_preference_type(n.type)
        and p.in_app_enabled = false
    )
    and (
      n.type <> 'scout_invite'
      or exists (
        select 1
        from public.event_invites i
        where i.user_id = n.user_id
          and i.event_id::text = n.payload ->> 'event_id'
          and i.status = 'visible'
      )
    )
  order by n.created_at desc, n.id desc
  limit p_limit;
$$;

revoke execute on function public.get_inbox_notifications(integer) from public, anon;
grant execute on function public.get_inbox_notifications(integer) to authenticated;

-- The badge number: unread notices in that same inbox, so a kind the member
-- switched off never counts.
create or replace function public.get_unread_notification_count()
returns integer
language sql
stable
security invoker
set search_path = public
as $$
  select count(*)::integer
  from public.get_inbox_notifications(null) n
  where n.read_at is null;
$$;

revoke execute on function public.get_unread_notification_count() from public, anon;
grant execute on function public.get_unread_notification_count() to authenticated;

-- The one write a member has on notifications. Security definer instead of
-- an UPDATE policy: a policy cannot limit WHICH columns change, and type,
-- payload and user_id must stay out of a client's reach. This only ever
-- sets read_at, only on the caller's own unread rows.
--   p_ids given -> those rows (ids that are not the caller's are ignored).
--   p_ids null  -> everything unread in the caller's inbox ("mark all").
-- Returns how many rows were marked.
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  marked_count integer;
begin
  if caller is null then
    raise exception 'mark_notifications_read requires an authenticated caller';
  end if;

  update public.notifications n
    set read_at = now()
    where n.user_id = caller
      and n.read_at is null
      and (
        (p_ids is not null and n.id = any(p_ids))
        or (p_ids is null and n.id in (select inbox.id from public.get_inbox_notifications(null) inbox))
      );
  get diagnostics marked_count = row_count;

  return marked_count;
end;
$$;

revoke execute on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;
