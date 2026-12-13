-- Ticket 007: a third reviewer decision alongside approve/decline -
-- "request changes" returns the proposal to the proposer with a note,
-- without rejecting it outright. ALTER TYPE ... ADD VALUE cannot be used
-- in the same transaction as a statement that references the new value,
-- so this is its own migration, ahead of 20261213020002's decide_approval().
alter type public.approval_status add value 'changes_requested';
