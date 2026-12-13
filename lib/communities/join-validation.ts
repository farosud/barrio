// Ticket 019: pure rules shared by the join-request form and its Server
// Actions. The same limits live in SQL (request_to_join(): 500 chars for the
// answer and the note, set_join_question(): 200 for the question) - keep the
// two in step.

export const JOIN_TEXT_MAX = 500;
export const JOIN_QUESTION_MAX = 200;

/** Trims and returns null for anything empty; over-long text is cut, never rejected, so the form can't lose someone's answer. */
export function cleanJoinText(raw: unknown, max: number = JOIN_TEXT_MAX): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  return trimmed.slice(0, max);
}

/** What request_to_join() can return. */
export const REQUEST_OUTCOMES = [
  "requested",
  "already_member",
  "already_pending",
  "cooldown",
  "too_many_pending",
  "not_accepting",
  "not_found",
] as const;

export type RequestOutcome = (typeof REQUEST_OUTCOMES)[number];

export function isRequestOutcome(value: unknown): value is RequestOutcome {
  return typeof value === "string" && (REQUEST_OUTCOMES as readonly string[]).includes(value);
}

/** Short es-AR message for every outcome except "requested", which the landing shows as its own pending state. */
export const REQUEST_OUTCOME_MESSAGES: Record<RequestOutcome, string> = {
  requested: "listo, mandamos tu solicitud.",
  already_member: "ya sos parte de esta comunidad.",
  already_pending: "ya pediste entrar. falta que la revisen.",
  cooldown: "tu última solicitud no se aprobó. probá de nuevo en unos días.",
  too_many_pending: "tenés muchas solicitudes abiertas. esperá a que respondan alguna.",
  not_accepting: "esta comunidad es pública: podés sumarte directo.",
  not_found: "no encontramos esa comunidad.",
};

/** What join_public_community() can return (ticket 017). */
export type JoinOutcome = "joined" | "request_required" | "invite_only" | "not_found";

export function isJoinOutcome(value: unknown): value is JoinOutcome {
  return value === "joined" || value === "request_required" || value === "invite_only" || value === "not_found";
}

export const JOIN_OUTCOME_MESSAGES: Record<Exclude<JoinOutcome, "joined">, string> = {
  request_required: "esta comunidad aprueba a quién entra. mandá una solicitud.",
  invite_only: "esta comunidad es solo con invitación.",
  not_found: "no encontramos esa comunidad.",
};

/** A request decision, as the Server Action reads it from the clicked button. */
export type JoinDecision = "approved" | "declined";

export function parseJoinDecision(value: unknown): JoinDecision | null {
  return value === "approved" || value === "declined" ? value : null;
}
