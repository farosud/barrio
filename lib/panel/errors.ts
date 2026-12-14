// Ticket 023: the panel's SQL functions raise short, user-facing Spanish
// messages (and ticket 005's change_member_role raises English ones). Server
// actions redirect back with a fixed code - never the raw message - so a
// crafted ?error= can only ever show one of these sentences.
type PanelError = { code: string; match: string; text: string };

const PANEL_ERRORS: PanelError[] = [
  { code: "no_panel", match: "el panel es solo para organizadores y admins", text: "el panel es solo para organizadores y admins." },
  { code: "report_note", match: "resolver un reporte requiere una nota", text: "para resolver un reporte escribí una nota." },
  { code: "report_self", match: "no podés gestionar un reporte sobre vos", text: "no podés gestionar un reporte sobre vos." },
  { code: "report_denied", match: "no podés gestionar este reporte", text: "este reporte solo lo gestionan los admins." },
  { code: "report_status", match: "estado de reporte inválido", text: "ese estado no existe." },
  { code: "reason", match: "hace falta un motivo", text: "escribí un motivo." },
  { code: "reason", match: "a reason is required", text: "escribí un motivo." },
  { code: "suspend_org_days", match: "los organizadores suspenden por 7 días", text: "los organizadores suspenden por 7 días." },
  { code: "suspend_days", match: "la suspensión es de 7 o 30 días", text: "la suspensión es de 7 o 30 días." },
  { code: "suspend_self", match: "no podés suspenderte a vos mismo", text: "no podés suspenderte a vos mismo." },
  { code: "suspend_denied", match: "no podés suspender a esta persona", text: "no podés suspender a esta persona." },
  { code: "suspend_role", match: "solo organizadores y admins pueden suspender", text: "solo organizadores y admins pueden suspender." },
  { code: "suspended_already", match: "esa persona ya está suspendida", text: "esa persona ya está suspendida." },
  { code: "not_member", match: "esa persona no es parte de la comunidad", text: "esa persona ya no es parte de la comunidad." },
  { code: "not_suspended", match: "esa persona no está suspendida", text: "esa persona no está suspendida." },
  { code: "lift_denied", match: "no podés levantar esta suspensión", text: "no podés levantar esta suspensión." },
  { code: "remove_admin", match: "solo un admin puede remover a alguien", text: "solo un admin puede remover a alguien." },
  { code: "remove_self", match: "no podés removerte a vos mismo", text: "no podés removerte a vos mismo." },
  { code: "reinstate_admin", match: "solo un admin puede volver a habilitar a alguien", text: "solo un admin puede volver a habilitar a alguien." },
  { code: "not_removed", match: "esa persona no fue removida", text: "esa persona no fue removida." },
  { code: "settings_admin", match: "solo un admin puede cambiar los ajustes", text: "solo un admin puede cambiar los ajustes." },
  { code: "settings_name", match: "el nombre tiene que tener entre 2 y 60 caracteres", text: "el nombre tiene que tener entre 2 y 60 caracteres." },
  { code: "settings_color", match: "elegí un color de la paleta", text: "elegí un color de la paleta." },
  { code: "settings_rules", match: "las reglas pueden tener hasta 2000 caracteres", text: "las reglas pueden tener hasta 2000 caracteres." },
  { code: "ideas_invalid", match: "lista de ideas inválida", text: "no pudimos guardar las ideas. probá de nuevo." },
  { code: "purpose_length", match: "el texto puede tener hasta 600 caracteres", text: "el texto puede tener hasta 600 caracteres." },
  { code: "promotion_admin", match: "solo un admin puede revisar las promociones", text: "solo un admin puede revisar las promociones." },
  { code: "promotion_off", match: "la promoción automática está apagada en esta comunidad", text: "la promoción automática está apagada: pasala a automática para revisar." },
  { code: "promotion_mode", match: "modo de promoción inválido", text: "ese modo de promoción no existe." },
  { code: "role_same", match: "ya tiene ese rol", text: "esa persona ya tiene ese rol." },
  { code: "role_denied", match: "not allowed to", text: "con tu rol no podés hacer ese cambio." },
  { code: "role_self", match: "cannot change your own role", text: "no podés cambiar tu propio rol." },
  { code: "role_last_admin", match: "last admin", text: "no podés dejar a la comunidad sin admin." },
];

/** The fixed code for an error thrown by a panel RPC, or "failed". */
export function panelErrorCode(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return PANEL_ERRORS.find((entry) => message.includes(entry.match))?.code ?? "failed";
}

/** The sentence for a ?error= code; unknown codes get the generic one. */
export function panelErrorText(code: string | undefined): string | null {
  if (!code) return null;
  return PANEL_ERRORS.find((entry) => entry.code === code)?.text ?? "no pudimos completar esa acción. probá de nuevo.";
}

const OK_TEXT: Record<string, string> = {
  report: "listo, actualizamos el reporte.",
  role: "listo, cambiamos el rol.",
  suspended: "listo, suspendimos a esa persona.",
  lifted: "listo, levantamos la suspensión.",
  removed: "listo, la persona ya no es parte de la comunidad.",
  // Reinstating lifts the ban; the person then comes back the way anyone new would, which depends on how the community lets people in.
  reinstated: "listo, esa persona puede volver a entrar con una invitación.",
  reinstated_public: "listo, esa persona ya puede volver a sumarse: la comunidad es pública.",
  reinstated_request: "listo, esa persona ya puede volver a pedir entrar.",
  settings: "listo, guardamos los ajustes.",
  invite: "listo.",
  invite_limits: "listo, guardamos el límite de invitaciones.",
  purpose_ideas: "listo, guardamos el texto y armamos ideas de planes a medida.",
  purpose_cleared: "listo, borramos el texto. las ideas vuelven a ser las generales.",
  purpose_no_model: "guardamos el texto. todavía no hay un modelo conectado para armar ideas a medida, así que siguen las generales.",
  purpose_ideas_failed: "guardamos el texto, pero no pudimos armar las ideas. tocá guardar de nuevo para reintentar.",
  promotion_mode: "listo, guardamos cómo se promueve a host de confianza.",
  promoted_some: "listo, promovimos a gente nueva a host de confianza (mirá los últimos movimientos).",
  promoted_none: "listo, por ahora nadie más cumple las reglas.",
};

/** The ok code after "habilitar de nuevo": says how the person can come back, per the community's access mode. */
export function reinstatedOkCode(accessMode: "public" | "request" | "invite_only" | undefined): string {
  if (accessMode === "public") return "reinstated_public";
  if (accessMode === "request") return "reinstated_request";
  return "reinstated";
}

export function panelOkText(code: string | undefined): string | null {
  return code ? (OK_TEXT[code] ?? null) : null;
}
