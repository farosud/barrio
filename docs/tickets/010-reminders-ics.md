# Ticket 010 — Email reminders, ICS and safety basics

**Status:** open  
**Branch:** `ticket/010-reminders-ics`  
**Depends on:** tickets 008, 009  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Remind members about plans they joined, let them add plans to their calendar, and finish the P0a safety basics.

## Scope

- Email reminders 24 hours and 2 hours before an event to going RSVPs, RSVP confirmation, event change and cancellation notices, and the feedback request after the event.
- Emails in local development are captured by the local mail catcher (Mailpit in the Supabase CLI stack or an equivalent local SMTP sink). No email provider account.
- A local scheduled job or command that sends due reminders idempotently.
- Per-event ICS download and add to Google/Apple calendar; per-member private ICS feed of RSVPs with a secret, rotatable URL.
- Notification preferences per type (email), and unsubscribe link in every email.
- Safety: report a person or event (mockup 17), block a person; blocked people don't see each other's events or RSVPs.

## Out of scope

- Web push (P0b), WhatsApp and Telegram (P1), weekly digest (follow-up).
- QR check-in (P0b).
- Resend or any hosted email service.

## Acceptance criteria

- Reminders are sent once per RSVP and reminder time; running the job twice sends no duplicates.
- ICS files open with correct title, time and zone; the private feed URL stops working after rotation.
- Event time or place changes notify going RSVPs.
- A blocked person's events and RSVPs are hidden from the blocker and vice versa.
- Reports are saved and visible to organizers.

## Spec references

- Section 3.10 (notifications), section 3.6 (calendar sync, cancellations), section 3.16 (safety core), mockups 15, 17.
