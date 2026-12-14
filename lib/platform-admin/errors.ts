// Ticket p0g-12: the admin_* SQL functions raise short, Spanish messages.
// Server Actions redirect back with a fixed code - never the raw message -
// same shape as lib/panel/errors.ts.
type AdminError = { code: string; match: string; text: string };

const ADMIN_ERRORS: AdminError[] = [
  { code: "not_staff", match: "esto es solo para el equipo de barrio", text: "esto es solo para el equipo de barrio." },
  { code: "reason", match: "hace falta un motivo", text: "escribí un motivo." },
  { code: "suspend_self", match: "no podés suspenderte a vos mismo", text: "no podés suspenderte a vos mismo." },
  { code: "user_not_found", match: "no encontramos a esa persona", text: "no encontramos a esa persona." },
  { code: "user_suspended_already", match: "esa persona ya está suspendida", text: "esa persona ya está suspendida." },
  { code: "user_not_suspended", match: "esa persona no está suspendida", text: "esa persona no está suspendida." },
  { code: "community_not_found", match: "no encontramos esa comunidad", text: "no encontramos esa comunidad." },
  { code: "community_suspended_already", match: "esa comunidad ya está suspendida", text: "esa comunidad ya está suspendida." },
  { code: "community_not_suspended", match: "esa comunidad no está suspendida", text: "esa comunidad no está suspendida." },
];

/** The fixed code for an error thrown by an admin_* RPC, or "failed". */
export function adminErrorCode(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return ADMIN_ERRORS.find((entry) => message.includes(entry.match))?.code ?? "failed";
}

/** The sentence for a ?error= code; unknown codes get the generic one. */
export function adminErrorText(code: string | undefined): string | null {
  if (!code) return null;
  return ADMIN_ERRORS.find((entry) => entry.code === code)?.text ?? "no pudimos completar esa acción. probá de nuevo.";
}

const OK_TEXT: Record<string, string> = {
  user_suspended: "listo, suspendimos a esa persona.",
  user_unsuspended: "listo, levantamos la suspensión.",
  community_suspended: "listo, suspendimos esa comunidad.",
  community_unsuspended: "listo, levantamos la suspensión de esa comunidad.",
};

export function adminOkText(code: string | undefined): string | null {
  return code ? (OK_TEXT[code] ?? null) : null;
}
