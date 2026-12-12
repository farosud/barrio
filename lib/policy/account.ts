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
