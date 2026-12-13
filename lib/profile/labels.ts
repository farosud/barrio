/** Onboarding never asks for a name, so most members have none yet; screens that list people say so instead of printing nothing. */
export const UNNAMED_MEMBER_LABEL = "sin nombre";

export function memberLabel(name: string | null | undefined): string {
  return name?.trim() || UNNAMED_MEMBER_LABEL;
}
