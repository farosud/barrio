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

// --- Ticket 021: the in-app inbox (/avisos) ---------------------------------
//
// NotificationType / NotificationPreferenceType above stay exactly ticket
// 010's EMAIL set on purpose: lib/notifications/job.ts and templates.ts are
// keyed by them, and no email exists for the kinds below. The inbox knows
// more kinds than the mailer does.

/** Every kind the inbox has copy for. notifications.type is plain text, so an unknown kind can still show up - lib/notifications/inbox.ts falls back to generic copy for it. */
export type InboxNotificationType =
  | NotificationType
  | "scout_invite"
  | "plan_approved"
  | "plan_declined"
  | "plan_changes_requested"
  // P0 gap: someone made the member a co-host of a plan (no switch: always shown).
  | "cohost_added"
  // Ticket P0G-14: a seat opened on the waitlist (6h to claim it); the
  // 24h-before "¿seguís yendo?" ask (4h to answer); or its silent timeout,
  // which moved "going" to "quizás". None has a switch - always shown.
  | "waitlist_offer"
  | "going_confirmation_prompt"
  | "going_confirmation_expired"
  // P0 gap (spec 3.16): a member going to a plan that is happening now tapped
  // "necesito ayuda"; sent to the host, co-hosts, organizers and admins. No
  // switch (always shown), and never held by quiet hours (type starts with "safety").
  | "safety_help_request"
  | "join_request_approved"
  | "join_request_declined"
  // Ticket 025: a host's announcement to the guests of a plan.
  | "announcement"
  // Ticket 018: a wave opened and the person had asked to be told ("ya entrás").
  | "wave_open"
  // P0G-13: the Monday weekly digest - one combined notice per member, in-app + push only.
  | "weekly_digest";

/**
 * notification_preferences.type for the "en la app" switch: ticket 010's
 * five plus the in-app-only ones. "plan_decision" covers plan_approved,
 * plan_declined and plan_changes_requested, the same way "reminder" covers
 * both reminder kinds; "announcement" (ticket 025) maps to itself. Mirrors
 * public.notification_preference_type() (SQL), which is what actually
 * filters the inbox.
 */
export type InAppPreferenceType =
  | NotificationPreferenceType
  | "scout_invite"
  | "plan_decision"
  | "announcement"
  | "wave_open"
  | "weekly_digest";

export const IN_APP_PREFERENCE_TYPES: InAppPreferenceType[] = [
  ...NOTIFICATION_PREFERENCE_TYPES,
  "scout_invite",
  "plan_decision",
  "announcement",
  "wave_open",
  "weekly_digest",
];

export const IN_APP_PREFERENCE_LABELS: Record<InAppPreferenceType, string> = {
  ...NOTIFICATION_PREFERENCE_LABELS,
  scout_invite: "invitaciones a planes pensados para gente como vos",
  plan_decision: "respuesta a un plan que propusiste (aprobado, rechazado o con cambios)",
  announcement: "avisos de quien organiza un plan al que vas o quizás vas",
  wave_open: "aviso de que se abrió la tanda de una comunidad a la que querés entrar",
  weekly_digest: "tu resumen semanal de planes, los lunes",
};

/** True for the five types that also have an email (ticket 010). */
export function isEmailPreferenceType(type: string): type is NotificationPreferenceType {
  return (NOTIFICATION_PREFERENCE_TYPES as string[]).includes(type);
}

export function isInAppPreferenceType(type: string): type is InAppPreferenceType {
  return (IN_APP_PREFERENCE_TYPES as string[]).includes(type);
}

/** Which "en la app" switch hides a given notice kind - null for a kind with no switch (always shown). */
export function inAppPreferenceTypeFor(type: string): InAppPreferenceType | null {
  if (type === "reminder_24h" || type === "reminder_2h") return "reminder";
  if (type === "plan_approved" || type === "plan_declined" || type === "plan_changes_requested") return "plan_decision";
  return isInAppPreferenceType(type) ? type : null;
}
