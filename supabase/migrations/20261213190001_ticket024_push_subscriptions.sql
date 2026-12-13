-- Ticket 024: web push. One row per device (browser) a member opted in on,
-- and the per-type "push" switch next to ticket 010's email one and ticket
-- 021's in-app one.
--
-- Decisions (also in docs/STATUS.md, ticket 024):
--   - The "global" push switch is simply having a subscription: opting out
--     on a device deletes its row. There is no separate on/off column.
--   - endpoint, p256dh and auth are a capability to show a notification on
--     that device. Only the owner reads them, through row level security.
--     There is deliberately NO policy for organizers or admins.
--   - No update policy: a client never edits a row. The one sanctioned
--     upsert is save_push_subscription() below.
--
-- Nothing existing is re-created here. The only shared object touched is
-- notification_preferences, which gets one more column; its type check is
-- left exactly as ticket 025 wrote it (no new type is needed).

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  expires_at timestamptz,
  constraint push_subscriptions_endpoint_key unique (endpoint),
  -- The job POSTs to this URL, so it is never anything but https, and
  -- never unbounded. lib/push/validation.ts checks more (no IP literals,
  -- no localhost) before a row is saved and again before every send.
  constraint push_subscriptions_endpoint_https
    check (endpoint ~ '^https://[^[:space:]]+$' and char_length(endpoint) <= 2048),
  constraint push_subscriptions_keys_length
    check (char_length(p256dh) between 1 and 255 and char_length(auth) between 1 and 255),
  constraint push_subscriptions_user_agent_length
    check (user_agent is null or char_length(user_agent) <= 300)
);

create index if not exists push_subscriptions_user_id_idx
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subscriptions read own rows" on public.push_subscriptions;
create policy "push_subscriptions read own rows"
  on public.push_subscriptions for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "push_subscriptions insert own rows" on public.push_subscriptions;
create policy "push_subscriptions insert own rows"
  on public.push_subscriptions for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "push_subscriptions delete own rows" on public.push_subscriptions;
create policy "push_subscriptions delete own rows"
  on public.push_subscriptions for delete
  to authenticated
  using (user_id = auth.uid());

-- What the opt-in button calls. Security definer because of one case plain
-- RLS cannot express: the same browser (same endpoint) used by a second
-- member after the first one signed out. The insert policy would hit the
-- unique endpoint and fail, and the first member's row is not the caller's
-- to delete. Here the endpoint moves to whoever opted in last on that
-- device, with the keys they sent - the device then only gets that
-- member's notices. Taking an endpoint over needs the endpoint itself,
-- which nobody but its owner can read.
create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  saved_id uuid;
begin
  if caller is null then
    raise exception 'save_push_subscription requires an authenticated caller';
  end if;

  insert into public.push_subscriptions as s (user_id, endpoint, p256dh, auth, user_agent)
  values (caller, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict on constraint push_subscriptions_endpoint_key do update
    set user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        user_agent = excluded.user_agent,
        created_at = now(),
        last_used_at = null,
        expires_at = null
  returning s.id into saved_id;

  return saved_id;
end;
$$;

revoke execute on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

-- Per-type push preference. Same "a missing row means on" rule as
-- email_enabled and in_app_enabled. A push goes out only when the member
-- has a subscription AND this switch AND the in-app switch allow the kind
-- (a notice the member hid from their inbox is never pushed either).
alter table public.notification_preferences
  add column if not exists push_enabled boolean not null default true;
