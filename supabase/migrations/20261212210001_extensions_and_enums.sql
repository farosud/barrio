-- Ticket 002: extensions and shared enums for the P0a data model.

create extension if not exists pgcrypto;

-- Membership role. Fixed set for P0a; per-community custom roles are P0b.
create type public.member_role as enum ('member', 'trusted_host', 'organizer', 'admin');

-- Event types covered by the fixed P0a permission matrix (lib/policy).
create type public.event_type as enum (
  'casual_meetup',
  'dinner',
  'workshop',
  'home',
  'trip',
  'paid',
  'group_call',
  'podcast_live'
);

-- Presencial / online / híbrido (brief.md, ticket 006).
create type public.location_type as enum ('in_person', 'online', 'hybrid');

-- "mandar a todos en Faro" vs "scoutear gente a la que le copa esto" (ticket 006, 012).
create type public.event_audience as enum ('everyone', 'scout');

create type public.approval_status as enum ('not_required', 'pending', 'approved', 'rejected');

create type public.rsvp_status as enum ('going', 'maybe', 'waitlist', 'not_going', 'cancelled');
