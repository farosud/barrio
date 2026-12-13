// Ticket 017: the 5-step wizard's form-level validation, run both
// client-side (instant feedback per step) and again in
// createCommunityAction (a client check alone can always be skipped by
// calling the action directly) - same split as
// lib/events/validation.ts's validateProposeEventForm. Slug availability
// itself is checked separately and live (lib/communities/create-community-
// actions.ts's checkSlugAvailabilityAction) since it needs a round trip to
// the database; this module only validates shape.
import { isPaletteKey } from "./palette";
import { isReservedSlug, isValidSlugFormat } from "./slug";

export type CommunityAccessMode = "public" | "request" | "invite_only";

export const ACCESS_MODES: readonly CommunityAccessMode[] = ["public", "request", "invite_only"];

export const MIN_NAME_LENGTH = 2;
export const MAX_NAME_LENGTH = 60;
export const MIN_ORGANIZER_INVITES = 0;
export const MAX_ORGANIZER_INVITES = 5;
export const MAX_RULES_LENGTH = 2000;

export type CreateCommunityFormInput = {
  name: string;
  slug: string;
  accentKey: string;
  accessMode: string;
  organizerInvites: number;
  rules: string;
};

export type CreateCommunityFormErrors = Partial<Record<keyof CreateCommunityFormInput, string>>;

export function isCommunityAccessMode(value: string): value is CommunityAccessMode {
  return (ACCESS_MODES as readonly string[]).includes(value);
}

export function validateNameStep(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < MIN_NAME_LENGTH || trimmed.length > MAX_NAME_LENGTH) {
    return `el nombre tiene que tener entre ${MIN_NAME_LENGTH} y ${MAX_NAME_LENGTH} caracteres.`;
  }
  return null;
}

export function validateSlugStep(slug: string): string | null {
  if (!isValidSlugFormat(slug)) {
    return "el link tiene que tener entre 3 y 30 caracteres: minúsculas, números y guiones simples.";
  }
  if (isReservedSlug(slug)) {
    return "ese link está reservado, probá otro.";
  }
  return null;
}

export function validatePaletteStep(accentKey: string): string | null {
  if (!isPaletteKey(accentKey)) {
    return "elegí un color para tu comunidad.";
  }
  return null;
}

export function validateAccessModeStep(accessMode: string): string | null {
  if (!isCommunityAccessMode(accessMode)) {
    return "elegí quién puede entrar.";
  }
  return null;
}

export function validateOrganizerInvitesStep(count: number): string | null {
  if (!Number.isInteger(count) || count < MIN_ORGANIZER_INVITES || count > MAX_ORGANIZER_INVITES) {
    return `elegí entre ${MIN_ORGANIZER_INVITES} y ${MAX_ORGANIZER_INVITES} links.`;
  }
  return null;
}

export function validateRulesStep(rules: string): string | null {
  if (rules.length > MAX_RULES_LENGTH) {
    return `las reglas no pueden superar los ${MAX_RULES_LENGTH} caracteres.`;
  }
  return null;
}

export function validateCreateCommunityForm(input: CreateCommunityFormInput): CreateCommunityFormErrors {
  const errors: CreateCommunityFormErrors = {};

  const nameError = validateNameStep(input.name);
  if (nameError) errors.name = nameError;

  const slugError = validateSlugStep(input.slug);
  if (slugError) errors.slug = slugError;

  const accentError = validatePaletteStep(input.accentKey);
  if (accentError) errors.accentKey = accentError;

  const accessModeError = validateAccessModeStep(input.accessMode);
  if (accessModeError) errors.accessMode = accessModeError;

  const organizerInvitesError = validateOrganizerInvitesStep(input.organizerInvites);
  if (organizerInvitesError) errors.organizerInvites = organizerInvitesError;

  const rulesError = validateRulesStep(input.rules);
  if (rulesError) errors.rules = rulesError;

  return errors;
}

export function hasCreateCommunityFormErrors(errors: CreateCommunityFormErrors): boolean {
  return Object.keys(errors).length > 0;
}
