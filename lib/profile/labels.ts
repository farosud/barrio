/** Onboarding never asks for a name, so most members have none yet; screens that list people say so instead of printing nothing. */
export const UNNAMED_MEMBER_LABEL = "sin nombre todavía";

export function memberLabel(name: string | null | undefined): string {
  return name?.trim() || UNNAMED_MEMBER_LABEL;
}

/** A name that may be the empty string (several SQL functions coalesce a missing name to '') becomes null. */
export function nameOrNull(name: string | null | undefined): string | null {
  return name?.trim() || null;
}

/**
 * For lists where two unnamed people would look like duplicates (the organizer
 * panel): the name, or "sin nombre todavía · #a1b2" with the first four
 * characters of the person's id so rows can be told apart.
 */
export function memberLabelWithId(name: string | null | undefined, userId: string): string {
  return nameOrNull(name) ?? UNNAMED_MEMBER_LABEL + " · #" + userId.slice(0, 4);
}
