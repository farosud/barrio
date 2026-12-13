// notifications.type (public.notifications) is a plain text column, not a
// Postgres enum - deliberately, so a second ticket building its own
// notification kind (e.g. ticket 012's scout invite) can add a new string
// value without touching this ticket's migrations or risking an enum
// collision (see docs/STATUS.md's ticket 010 note).

/** Every in-app notification kind ticket 010 produces. */
export type NotificationType =
  | "reminder_24h"
  | "reminder_2h"
  | "rsvp_confirmation"
  | "event_changed"
  | "event_cancelled"
  | "feedback_request";

/**
 * notification_preferences.type: coarser than NotificationType on purpose -
 * ticket 010 lists exactly five categories a member can turn email off
 * for ("reminders", "RSVP confirmation", "event change", "cancellation",
 * "feedback request"), not a separate switch for the 24h vs. 2h reminder.
 */
export type NotificationPreferenceType =
  | "reminder"
  | "rsvp_confirmation"
  | "event_changed"
  | "event_cancelled"
  | "feedback_request";

export const NOTIFICATION_PREFERENCE_TYPES: NotificationPreferenceType[] = [
  "reminder",
  "rsvp_confirmation",
  "event_changed",
  "event_cancelled",
  "feedback_request",
];

export const NOTIFICATION_PREFERENCE_LABELS: Record<NotificationPreferenceType, string> = {
  reminder: "recordatorios antes del plan (24hs y 2hs)",
  rsvp_confirmation: "confirmación cuando te anotás a un plan",
  event_changed: "avisos cuando un plan cambia de horario o lugar",
  event_cancelled: "avisos cuando un plan se cancela",
  feedback_request: "pedido de feedback después del plan",
};

/** Which preference row gates a given notification's email - see lib/notifications/preferences.ts. */
export function preferenceTypeFor(type: NotificationType): NotificationPreferenceType {
  if (type === "reminder_24h" || type === "reminder_2h") return "reminder";
  return type;
}
