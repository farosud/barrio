-- P0 gap: tell a member in the app when they are made a co-host.
-- Same signature as before, so the grants (authenticated only) are kept;
-- they are restated anyway. notifications.type is plain text, so no
-- constraint changes. One notice per plan and person (dedupe_key), so
-- removing and re-adding someone doesn't ping them twice.

create or replace function public.add_event_cohost(p_event_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  ev public.events;
  cohost_count int;
begin
  if caller is null then
    raise exception 'add_event_cohost requires an authenticated caller';
  end if;

  select * into ev from public.events where id = p_event_id;
  if not found or not public.manages_event(p_event_id, caller) then
    raise exception 'no podés sumar coanfitriones a este plan';
  end if;

  if ev.status not in ('pending_approval', 'published') or ev.start_at <= now() then
    raise exception 'este plan ya no se puede cambiar';
  end if;

  if p_user_id is null or p_user_id = ev.host_id then
    raise exception 'esa persona ya organiza el plan';
  end if;

  if not public.is_member_of(ev.community_id, p_user_id)
     or exists (select 1 from public.community_removals cr where cr.community_id = ev.community_id and cr.user_id = p_user_id) then
    raise exception 'esa persona no es parte de la comunidad';
  end if;

  if public.has_block_between(ev.host_id, p_user_id) or public.has_block_between(caller, p_user_id) then
    raise exception 'no podés sumar a esa persona';
  end if;

  if exists (select 1 from public.event_cohosts where event_id = p_event_id and user_id = p_user_id) then
    return;
  end if;

  select count(*) into cohost_count from public.event_cohosts where event_id = p_event_id;
  if cohost_count >= 5 then
    raise exception 'un plan puede tener hasta 5 coanfitriones';
  end if;

  insert into public.event_cohosts (event_id, user_id) values (p_event_id, p_user_id);

  -- In-app notice for the new co-host (not for someone adding themselves).
  if p_user_id <> caller then
    insert into public.notifications (user_id, type, payload, dedupe_key)
    values (
      p_user_id,
      'cohost_added',
      jsonb_build_object('event_id', p_event_id, 'title', ev.title),
      'cohost_added:' || p_event_id || ':' || p_user_id
    )
    on conflict (dedupe_key) do nothing;
  end if;
end;
$$;

revoke all on function public.add_event_cohost(uuid, uuid) from public, anon;
grant execute on function public.add_event_cohost(uuid, uuid) to authenticated;
