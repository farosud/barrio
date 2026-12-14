-- P0 gap: let a hard delete of an account go through even when the account
-- has history (spec 3.1, account deletion; follow-up to P0G-11).
--
-- Until now the "known gap" in docs/tickets/p0g-11-account-deletion.md was
-- real: sixteen foreign keys into public.users had no ON DELETE action (or
-- were NOT NULL), so deleting an auth user who had ever created an invite,
-- decided an approval, changed a role, filed a report, checked someone in,
-- opened a wave or appeared in an audit log failed at the database and rolled
-- the whole delete back. The job would retry that account forever.
--
-- Decision (task brief, 14 Dec 2026): keep every one of those rows - they are
-- safety and audit records (spec section 6 retention) or plain history - and
-- anonymize the person by nulling the reference: ON DELETE SET NULL, with the
-- NOT NULL dropped where it was set. Nothing here deletes a row.
--
-- Two CHECK constraints tied a "who" column to another column, so they would
-- have rejected the SET NULL and are relaxed to say the same thing in a way
-- that survives deletion:
--   - role_changes_actor_or_automatic: "an actor, or automatic" becomes
--     "automatic changes never have an actor" (a manual change whose actor
--     deleted their account keeps a null actor, shown as "alguien que ya no
--     está").
--   - rsvp_no_shows_marked_by_consistency / _cleared_consistency: "host marks
--     have marked_by, auto marks do not" becomes "an auto mark never has
--     marked_by"; "cleared_by implies cleared_at".
--
-- Not changed: community_removals.user_id, the removed person's own record,
-- already cascades with the account (nothing to remember about someone who no
-- longer exists); and invites a deleted member created stay valid. Whether to
-- revoke them is a product question (see the ticket).

do $$
declare
  target record;
  fk_name text;
begin
  for target in
    select * from (values
      ('approvals', 'decided_by'),
      ('communities', 'created_by'),
      ('community_removals', 'removed_by'),
      ('invites', 'created_by'),
      ('join_requests', 'decided_by'),
      ('panel_audit_log', 'actor_id'),
      ('panel_audit_log', 'target_user_id'),
      ('platform_staff_audit_log', 'actor_id'),
      ('platform_staff_audit_log', 'target_user_id'),
      ('reports', 'reporter_id'),
      ('reports', 'resolved_by'),
      ('role_changes', 'actor_user_id'),
      ('role_changes', 'target_user_id'),
      ('rsvp_no_shows', 'cleared_by'),
      ('rsvp_no_shows', 'marked_by'),
      ('rsvps', 'checked_in_by'),
      ('waves', 'created_by')
    ) as t(tbl, col)
  loop
    select c.conname into fk_name
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.contype = 'f'
      and c.conrelid = ('public.' || target.tbl)::regclass
      and c.confrelid = 'public.users'::regclass
      and a.attname = target.col;

    if fk_name is null then
      raise exception 'no foreign key from public.%.% to public.users', target.tbl, target.col;
    end if;

    execute format('alter table public.%I drop constraint %I', target.tbl, fk_name);
    execute format('alter table public.%I alter column %I drop not null', target.tbl, target.col);
    execute format(
      'alter table public.%I add constraint %I foreign key (%I) references public.users (id) on delete set null',
      target.tbl, fk_name, target.col
    );
  end loop;
end;
$$;

alter table public.role_changes drop constraint role_changes_actor_or_automatic;
alter table public.role_changes add constraint role_changes_automatic_has_no_actor
  check (not automatic or actor_user_id is null);

alter table public.rsvp_no_shows drop constraint rsvp_no_shows_marked_by_consistency;
alter table public.rsvp_no_shows add constraint rsvp_no_shows_marked_by_consistency
  check (source = 'host' or marked_by is null);

alter table public.rsvp_no_shows drop constraint rsvp_no_shows_cleared_consistency;
alter table public.rsvp_no_shows add constraint rsvp_no_shows_cleared_consistency
  check (cleared_by is null or cleared_at is not null);
