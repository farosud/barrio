# Ticket 003 — Auth and invite landing

**Status:** open  
**Branch:** `ticket/003-auth`  
**Depends on:** ticket 002  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Let people sign up and sign in with Google or email and password, verify their email, recover a password, and land in Faro from an invite link.

## Scope

- Welcome screen (mockup 01): "seguir con Google", "usar email y contraseña".
- Supabase Auth: Google OAuth and email/password (minimum 10 characters). Google OAuth is configured locally with credentials kept in `.env.local` only; if Google credentials aren't available, email/password works and Google is left behind a config flag.
- Email verification by 6-digit code or magic link, 15 minutes. Local mail goes to the Supabase CLI mail catcher. Unverified accounts can browse but cannot RSVP or propose.
- Password reset link, 30 minutes, single use.
- Age confirmation: under 18 blocked.
- Invite landing: invite code carried through sign-up so the member joins the right community.
- Same email via Google and password links accounts after email verification.

## Out of scope

- Apple sign-in (P1), TOTP 2FA (can follow later in P0), account deletion UI (follow-up).
- Waves, join requests (P0b).
- Any email provider account.

## Acceptance criteria

- A new user can sign up with email/password, verify through the local mail catcher, and reach onboarding.
- Unverified users cannot RSVP or propose (enforced server-side and by policy).
- An invite link with a valid code adds the verified user to that community; an expired or invalid code shows "pedile un link nuevo a quien te invitó".
- Wrong password shows a neutral message.
- No credentials committed.

## Spec references

- Section 3.1 (accounts and sign-up), section 2 (auth screens), mockup 01.
