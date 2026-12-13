-- Bug fix (preview, ticket 008 "counts update correctly"): the weekly feed,
-- the event detail page and the MCP get_event tool counted "going" RSVPs by
-- selecting from public.rsvps directly. The rsvps SELECT policy
-- (20261212210007) only lets a member read their own row or rows of events
-- they manage, so a plain member saw "0 de N lugares ocupados" on every card
-- for plans other people had RSVP'd to, and the feed's popularity reason
-- ("ya confirmaron N en faro") never fired for them.
--
-- Fix: a security definer function that returns only the aggregate count
-- per event - never who RSVP'd - and only for events the caller can already
-- read under the events SELECT policy "events read within community,
-- status, scout and rsvp aware" (20261213080003). The visibility rules below
-- mirror that policy; keep them in sync if it changes.

create function public.get_event_going_counts(p_event_ids uuid[])
returns table (event_id uuid, going_count integer)
language sql
stable
security definer
set search_path = public
as $$
  select e.id, (
    select count(*)::int
    from public.rsvps r
    where r.event_id = e.id and r.status = 'going'
  )
  from public.events e
  where e.id = any(p_event_ids)
    and auth.uid() is not null
    and public.is_member_of(e.community_id, auth.uid())
    and not public.has_block_between(e.host_id, auth.uid())
    and (
      e.host_id = auth.uid()
      or public.manages_event(e.id, auth.uid())
      or exists (
        select 1 from public.rsvps own
        where own.event_id = e.id and own.user_id = auth.uid()
      )
      or (
        e.status = 'published'
        and (
          e.audience = 'everyone'
          or exists (
            select 1 from public.event_invites ei
            where ei.event_id = e.id
              and ei.user_id = auth.uid()
              and ei.status = 'visible'
          )
        )
      )
    );
$$;

revoke execute on function public.get_event_going_counts(uuid[]) from public, anon;
grant execute on function public.get_event_going_counts(uuid[]) to authenticated;
