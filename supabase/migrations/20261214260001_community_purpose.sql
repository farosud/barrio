-- Community purpose: a short text where the community's admin says what the
-- community does and what it is for. The proponer "ideas para vos" deck reads
-- it and deals ideas about those themes (lib/suggestions/community-focus.ts).
-- Members of the community can read it through the existing
-- "communities read own communities" policy; only an admin can change it,
-- through set_community_purpose() below.

alter table public.communities add column if not exists purpose text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'communities_purpose_length_check') then
    alter table public.communities
      add constraint communities_purpose_length_check check (purpose is null or char_length(purpose) <= 600);
  end if;
end;
$$;

-- Admin-only, same shape and audit trail as set_invite_limits_enabled().
-- An empty text clears the purpose.
create or replace function public.set_community_purpose(p_community_id uuid, p_purpose text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  clean text := nullif(btrim(coalesce(p_purpose, '')), '');
  before_value text;
  found_id uuid;
begin
  if caller is null or not public.is_community_admin(p_community_id, caller) then
    raise exception 'solo un admin puede cambiar los ajustes';
  end if;

  if clean is not null and char_length(clean) > 600 then
    raise exception 'el texto puede tener hasta 600 caracteres';
  end if;

  select c.id, c.purpose into found_id, before_value from public.communities c where c.id = p_community_id for update;
  if found_id is null then
    raise exception 'comunidad no encontrada';
  end if;
  if before_value is not distinct from clean then
    return clean;
  end if;

  update public.communities set purpose = clean, updated_at = now() where id = p_community_id;
  insert into public.panel_audit_log (community_id, actor_id, action, target_id, details)
    values (p_community_id, caller, 'settings_update', p_community_id,
            jsonb_build_object('before', jsonb_build_object('purpose', before_value),
                               'after', jsonb_build_object('purpose', clean)));
  return clean;
end;
$$;

revoke execute on function public.set_community_purpose(uuid, text) from public, anon;
grant execute on function public.set_community_purpose(uuid, text) to authenticated;
