// Ticket 003: account-level rules checked both client-side (so the sign-up
// form can show a message before submitting) and server-side in the Server
// Action (so the check can't be skipped by calling the action directly).

/** Supabase Auth itself also enforces this; checked again here so the UI and the Server Action agree. */
export const MIN_PASSWORD_LENGTH = 10;

export function isValidPassword(password: string): boolean {
  return password.length >= MIN_PASSWORD_LENGTH;
}

/**
 * The sign-up age gate is a self-attestation checkbox ("confirmo que tengo
 * 18 años o más"), not a birthdate field. `ageConfirmed` is whatever the
 * checkbox's checked state was; sign-up must not proceed unless it is true.
 */
export function meetsAgeRequirement(ageConfirmed: boolean): boolean {
  return ageConfirmed === true;
}

/**
 * Ticket 016: the code of conduct checkbox at sign-up, same shape as the
 * age gate above - a self-attestation checkbox, enforced here so the
 * Server Action can't be skipped, recorded (not enforced) by
 * users.conduct_accepted_at via sign-up's own user metadata.
 */
export function meetsConductRequirement(conductAccepted: boolean): boolean {
  return conductAccepted === true;
}

/**
 * The code of conduct's version string, stamped on acceptance
 * (users.conduct_version / the sign-up metadata's conduct_version field).
 * Mirrored in supabase/migrations/20261213110002_ticket016_conduct.sql's
 * comment - keep both in sync. Bump this if the copy at /conducta ever
 * changes meaningfully enough that past acceptances should be considered
 * stale (nothing re-prompts on a version bump yet - P0a has only ever had
 * one version).
 */
export const CONDUCT_VERSION = "2026-12-13";
