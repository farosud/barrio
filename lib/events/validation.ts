import {
  isValidEventLocation,
  isValidMaxPeople,
  MAX_MAX_PEOPLE,
  MIN_MAX_PEOPLE,
  requiresOnlineUrl,
  requiresSafetyChecklist,
  type EventAudience,
  type EventType,
  type LocationType,
  type MemberRole,
} from "@/lib/policy";
import { DEFAULT_TIME_ZONE, parseZonedLocal } from "@/lib/time/zone";
import { isSafetyChecklistComplete } from "./safety-checklist";
import { validateEventExtras } from "./extras";

export type ProposeEventFormInput = {
  title: string;
  type: EventType | null;
  locationType: LocationType;
  address: string;
  onlineUrl: string;
  startAt: string; // datetime-local value
  /** Optional end, datetime-local value; "" or missing for none (spec 3.6: start and end). */
  endAt?: string;
  /** Optional (P0G-06). */
  accessibilityNotes?: string;
  whatsappUrl?: string;
  maxPeople: string;
  audience: EventAudience;
  repeatWeekly: boolean;
  checklistCheckedIds: string[];
};

export type ProposeEventFormErrors = Partial<Record<keyof ProposeEventFormInput, string>>;

/** The max people quick-pick chips shown on the propose form (ticket 006). */
export const MAX_PEOPLE_QUICK_PICKS = [6, 12, 20, 40];

export { MAX_MAX_PEOPLE, MIN_MAX_PEOPLE };

/**
 * Form-level validation for the propose screen, run both client-side (for
 * instant feedback) and server-side in the Server Action, since a client
 * check alone can always be skipped by calling the action directly.
 */
export function validateProposeEventForm(
  input: ProposeEventFormInput,
  role: MemberRole,
  timeZone: string = DEFAULT_TIME_ZONE,
): ProposeEventFormErrors {
  const errors: ProposeEventFormErrors = {};

  if (!input.title.trim()) {
    errors.title = "ponele un nombre al plan";
  }

  if (!input.type) {
    errors.type = "elegí un tipo de plan";
  }

  const startAt = parseZonedLocal(input.startAt, timeZone);
  if (!input.startAt || Number.isNaN(startAt.getTime())) {
    errors.startAt = "elegí un día y una hora";
  } else if (startAt.getTime() < Date.now()) {
    errors.startAt = "elegí una fecha futura";
  }

  if (input.endAt) {
    const endAt = parseZonedLocal(input.endAt, timeZone);
    if (Number.isNaN(endAt.getTime())) {
      errors.endAt = "esa hora de fin no es válida";
    } else if (!Number.isNaN(startAt.getTime()) && endAt.getTime() <= startAt.getTime()) {
      errors.endAt = "el fin tiene que ser después del inicio";
    }
  }

  Object.assign(errors, validateEventExtras(input));

  const maxPeopleNumber = Number(input.maxPeople);
  if (!input.maxPeople || !isValidMaxPeople(maxPeopleNumber)) {
    errors.maxPeople = `el cupo tiene que ser un número entero entre ${MIN_MAX_PEOPLE} y ${MAX_MAX_PEOPLE}`;
  }

  if (requiresOnlineUrl(input.locationType) && !isValidEventLocation({ locationType: input.locationType, onlineUrl: input.onlineUrl || null })) {
    errors.onlineUrl = "pegá un link válido (http o https) para la llamada o transmisión";
  }

  if (input.locationType !== "online" && !input.address.trim()) {
    errors.address = "contanos el lugar";
  }

  if (input.type && requiresSafetyChecklist(role, input.type) && !isSafetyChecklistComplete(input.checklistCheckedIds)) {
    errors.checklistCheckedIds = "confirmá los tres puntos de seguridad antes de enviar";
  }

  return errors;
}

export function hasProposeEventFormErrors(errors: ProposeEventFormErrors): boolean {
  return Object.keys(errors).length > 0;
}
