import {
  canProposeEventType,
  isValidEventLocation,
  isValidMaxPeople,
  MAX_MAX_PEOPLE,
  MIN_MAX_PEOPLE,
  requiresOnlineUrl,
  type EventType,
  type LocationType,
  type MemberRole,
} from "@/lib/policy";
import { DEFAULT_TIME_ZONE, parseZonedLocal } from "@/lib/time/zone";
import { validateEventExtras } from "./extras";

export type EditEventFormInput = {
  title: string;
  type: EventType;
  locationType: LocationType;
  address: string;
  onlineUrl: string;
  startAt: string; // datetime-local value
  endAt: string; // datetime-local value, "" for none
  maxPeople: string;
  /** Optional (P0G-06). */
  accessibilityNotes?: string;
  whatsappUrl?: string;
};

export type EditEventFormErrors = Partial<Record<keyof EditEventFormInput, string>>;

export { MAX_MAX_PEOPLE, MIN_MAX_PEOPLE };

/**
 * Edit-form validation (ticket 013), run both client-side and again in
 * updateEventAction before ever calling update_event() - same two-layer
 * pattern as ticket 006's validateProposeEventForm.
 *
 * `hostRole` and `currentType` decide whether a *changed* type is still
 * something the event's own host could propose: lib/policy's permission
 * matrix is keyed by the proposer's role, not necessarily the editor's -
 * an organizer editing a member's event must still respect what that
 * member's role allows (mirrored by update_event()'s own check, which
 * only re-evaluates the outcome when the type actually changes).
 * `goingCount` refuses lowering max_people below the number of members
 * already going (ticket 013 acceptance criterion).
 */
export function validateEditEventForm(
  input: EditEventFormInput,
  options: { currentType: EventType; hostRole: MemberRole; goingCount: number; timeZone?: string },
): EditEventFormErrors {
  const errors: EditEventFormErrors = {};

  if (!input.title.trim()) {
    errors.title = "ponele un nombre al plan";
  }

  if (input.type !== options.currentType && !canProposeEventType(options.hostRole, input.type)) {
    errors.type = "el host no puede proponer este tipo de plan con su rol actual.";
  }

  const timeZone = options.timeZone ?? DEFAULT_TIME_ZONE;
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

  const maxPeopleNumber = Number(input.maxPeople);
  if (!input.maxPeople || !isValidMaxPeople(maxPeopleNumber)) {
    errors.maxPeople = `el cupo tiene que ser un número entero entre ${MIN_MAX_PEOPLE} y ${MAX_MAX_PEOPLE}`;
  } else if (maxPeopleNumber < options.goingCount) {
    errors.maxPeople = `ya van ${options.goingCount} personas - no podés bajar el cupo por debajo de eso`;
  }

  Object.assign(errors, validateEventExtras(input));

  if (requiresOnlineUrl(input.locationType) && !isValidEventLocation({ locationType: input.locationType, onlineUrl: input.onlineUrl || null })) {
    errors.onlineUrl = "pegá un link válido (http o https) para la llamada o transmisión";
  }

  if (input.locationType !== "online" && !input.address.trim()) {
    errors.address = "contanos el lugar";
  }

  return errors;
}

export function hasEditEventFormErrors(errors: EditEventFormErrors): boolean {
  return Object.keys(errors).length > 0;
}
