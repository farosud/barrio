-- Ticket 009: get_feedback_aggregate(), the only way a host/organizer/
-- admin ever sees anything feedback-shaped - never an individual row
-- (20261213050001 already took that away from the RLS policy; this is
-- the replacement). Returns nulls instead of real numbers - including
-- the response count itself, so a host can never use "1 response" to
-- narrow down who said what - until there are at least 3 responses AND
-- 24 hours have passed since the plan ended (ticket 009: "hosts see
-- aggregated results only after at least 3 responses and 24 hours").
-- Mirrored by lib/feedback/aggregate.ts's isAggregateReady() (same two
-- numbers: 3 responses, 24 hours) for the unit-testable version of this
-- same rule.
create function public.get_feedback_aggregate(p_event_id uuid)
returns table (
  ready boolean,
  response_count integer,
  avg_rating numeric,
  avg_host_rating numeric,
  tag_counts jsonb
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  count_so_far integer;
  ready_at timestamptz;
begin
  if caller is null or not public.manages_event(p_event_id, caller) then
    raise exception 'only the host or organizers can see feedback results';
  end if;

  select count(*)::int into count_so_far from public.feedback where event_id = p_event_id;
  ready_at := public.event_effective_end_at(p_event_id) + interval '24 hours';

  if count_so_far < 3 or now() < ready_at then
    return query select false, null::integer, null::numeric, null::numeric, null::jsonb;
    return;
  end if;

  return query
    select
      true,
      count_so_far,
      (select avg(rating) from public.feedback where event_id = p_event_id),
      (select avg(host_rating) from public.feedback where event_id = p_event_id),
      (
        select coalesce(jsonb_object_agg(tag, tag_count), '{}'::jsonb)
        from (
          select tag, count(*) as tag_count
          from public.feedback, unnest(tags) as tag
          where event_id = p_event_id
          group by tag
        ) tag_totals
      );
end;
$$;

grant execute on function public.get_feedback_aggregate(uuid) to authenticated;
