-- P0 gap (spec 3.6 fields): accessibility notes and a WhatsApp group link.
--
-- Accessibility notes are public within the community, so they are a plain
-- column on events. The WhatsApp link is gated like the online link: it
-- lives in its own table, readable only by a "going" member, the host, a
-- co-host or an organizer/admin (same policy as event_online_links).
-- Neither is written directly by clients: set_event_extras() checks
-- manages_event() and validates both values.

alter table public.events
  add column accessibility_notes text
  constraint events_accessibility_notes_length check (accessibility_notes is null or char_length(accessibility_notes) <= 500);

create table public.event_whatsapp_links (
  event_id uuid primary key references public.events (id) on delete cascade,
  whatsapp_url text not null
    constraint event_whatsapp_links_url_check check (whatsapp_url ~ '^https://(chat\.whatsapp\.com|wa\.me|api\.whatsapp\.com|whatsapp\.com)/[^[:space:]]+$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.event_whatsapp_links enable row level security;

create policy "event_whatsapp_links read when going or managing"
  on public.event_whatsapp_links for select
  to authenticated
  using (
    public.is_going_to_event(event_id, auth.uid())
    or public.manages_event(event_id, auth.uid())
  );

revoke all on public.event_whatsapp_links from anon;

create function public.set_event_extras(
  p_event_id uuid,
  p_accessibility_notes text,
  p_whatsapp_url text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  ev public.events;
  notes text := nullif(btrim(coalesce(p_accessibility_notes, '')), '');
  link text := nullif(btrim(coalesce(p_whatsapp_url, '')), '');
begin
  if caller is null then
    raise exception 'set_event_extras requires an authenticated caller';
  end if;

  select * into ev from public.events where id = p_event_id;
  if not found or not public.manages_event(p_event_id, caller) then
    raise exception 'no podés editar este plan';
  end if;

  if ev.status not in ('pending_approval', 'published') then
    raise exception 'este plan ya no se puede cambiar';
  end if;

  if notes is not null and char_length(notes) > 500 then
    raise exception 'las notas de accesibilidad pueden tener hasta 500 caracteres';
  end if;

  if link is not null and link !~ '^https://(chat\.whatsapp\.com|wa\.me|api\.whatsapp\.com|whatsapp\.com)/[^[:space:]]+$' then
    raise exception 'pegá un link de WhatsApp válido (chat.whatsapp.com o wa.me)';
  end if;

  update public.events set accessibility_notes = notes, updated_at = now() where id = p_event_id;

  if link is null then
    delete from public.event_whatsapp_links where event_id = p_event_id;
  else
    insert into public.event_whatsapp_links (event_id, whatsapp_url) values (p_event_id, link)
      on conflict (event_id) do update set whatsapp_url = excluded.whatsapp_url, updated_at = now();
  end if;
end;
$$;

revoke all on function public.set_event_extras(uuid, text, text) from public, anon;
grant execute on function public.set_event_extras(uuid, text, text) to authenticated;
