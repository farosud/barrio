-- Ticket 018: three more reasons an invite link can fail (a wave link).
-- Kept in a file of its own: a new enum value cannot be used in the
-- transaction that adds it, and 20261213200003 uses all three.
alter type public.invite_preview_reason add value if not exists 'not_open_yet';
alter type public.invite_preview_reason add value if not exists 'wave_closed';
alter type public.invite_preview_reason add value if not exists 'wave_full';
