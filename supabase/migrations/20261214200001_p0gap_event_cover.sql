-- P0 gap (spec 3.6): event cover image upload, on the Supabase Storage free tier.
--
-- Where the file lives
--   Private bucket 'event-covers', 5 MB per file, JPEG / PNG / WebP only (the
--   Storage API enforces both limits). Object path:
--     <community_id>/<event_id>/<uuid>.<jpg|png|webp>
--   The path is what events.cover_url stores; the app turns it into a one-hour
--   signed URL when it renders. A cover is never public: only members of the
--   event's community can read it, so a private community's covers don't leak
--   through a guessed URL.
--
-- Who can do what (RLS on storage.objects)
--   read    : a current (not suspended) member of the path's community
--   upload  : someone who manages the event in the path: host, co-host,
--             organizer or admin (manages_event()), and the community folder
--             must be the event's own community
--   delete  : same as upload (used to clean up a replaced or removed cover)
--   update  : nobody. Every upload gets a fresh uuid name, so nothing is
--             overwritten.
--
-- The two policy helpers are security invoker and only wrap manages_event()
-- and is_member_of(). They parse the path with a regex first, so a
-- malformed name is refused instead of raising a cast error.
--
-- set_event_cover() is the only way to point an event at a file (or to clear
-- it): the file must exist in the bucket under this event's own folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-covers', 'event-covers', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create function public.event_cover_path_manageable(p_name text)
returns boolean
language sql
stable
set search_path = public
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    then exists (
      select 1 from public.events e
      where e.id = split_part(p_name, '/', 2)::uuid
        and e.community_id = split_part(p_name, '/', 1)::uuid
        and public.manages_event(e.id, auth.uid())
    )
    else false
  end;
$$;

create function public.event_cover_path_readable(p_name text)
returns boolean
language sql
stable
set search_path = public
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    then public.is_member_of(split_part(p_name, '/', 1)::uuid, auth.uid())
    else false
  end;
$$;

revoke execute on function public.event_cover_path_manageable(text) from public, anon;
revoke execute on function public.event_cover_path_readable(text) from public, anon;
grant execute on function public.event_cover_path_manageable(text) to authenticated;
grant execute on function public.event_cover_path_readable(text) to authenticated;

create policy "event covers read by members"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'event-covers' and public.event_cover_path_readable(name));

create policy "event covers upload by managers"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'event-covers' and public.event_cover_path_manageable(name));

create policy "event covers delete by managers"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'event-covers' and public.event_cover_path_manageable(name));

create function public.set_event_cover(p_event_id uuid, p_cover_path text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  event_row public.events;
begin
  if caller is null then
    raise exception 'set_event_cover requires an authenticated caller';
  end if;

  select * into event_row from public.events where id = p_event_id for update;
  if event_row.id is null then
    raise exception 'event_cover_not_found';
  end if;

  if not public.manages_event(p_event_id, caller) then
    raise exception 'event_cover_forbidden';
  end if;

  if event_row.status not in ('pending_approval', 'published') then
    raise exception 'event_cover_closed';
  end if;

  if p_cover_path is not null then
    if p_cover_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
       or split_part(p_cover_path, '/', 1) <> event_row.community_id::text
       or split_part(p_cover_path, '/', 2) <> event_row.id::text then
      raise exception 'event_cover_bad_path';
    end if;

    if not exists (select 1 from storage.objects where bucket_id = 'event-covers' and name = p_cover_path) then
      raise exception 'event_cover_missing_file';
    end if;
  end if;

  update public.events set cover_url = p_cover_path, updated_at = now() where id = p_event_id;
end;
$$;

revoke execute on function public.set_event_cover(uuid, text) from public, anon;
grant execute on function public.set_event_cover(uuid, text) to authenticated;
