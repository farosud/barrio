// es-AR copy for auth errors, shared by every auth page so the same error
// code always reads the same way (see AGENTS.md: UI copy is Argentine
// Spanish with voseo).

export const INVITE_INVALID_MESSAGE = "pedile un link nuevo a quien te invitó";

export const AUTH_ERROR_MESSAGES: Record<string, string> = {
  weak_password: "la contraseña tiene que tener al menos 10 caracteres.",
  age_not_confirmed: "tenés que confirmar que sos mayor de 18 años para seguir.",
  conduct_not_accepted: "tenés que aceptar el código de conducta para seguir.",
  invalid_email: "ese email no parece válido.",
  email_in_use: "ese email ya tiene una cuenta. ¿querés iniciar sesión?",
  signup_failed: "no pudimos crear tu cuenta. probá de nuevo.",
  // Deliberately the same message for "no existe esa cuenta" and "la
  // contraseña está mal" - ticket 003: wrong password shows a neutral
  // message, never which part was wrong.
  invalid_credentials: "el email o la contraseña no coinciden.",
  invalid_code: "ese código no es válido o venció. pedí uno nuevo.",
  invite_invalid: INVITE_INVALID_MESSAGE,
  // P0 gap (spec 3.5): the invite itself was fine, but its creator already
  // used up their invites for the month - clear that it's not on the
  // invitee, unlike invite_invalid above.
  invite_capped: "no te pudimos sumar: quien te invitó ya usó sus invitaciones de este mes. pedile que te mande otro link el mes que viene, o pedile una invitación a otra persona.",
  link_expired: "ese link venció o ya se usó. pedí uno nuevo.",
  reset_failed: "no pudimos enviar el mail. probá de nuevo en un rato.",
  google_unavailable: "iniciar sesión con Google no está disponible todavía.",
};

export function authErrorMessage(code: string | undefined | null): string | null {
  if (!code) return null;
  return AUTH_ERROR_MESSAGES[code] ?? "algo salió mal. probá de nuevo.";
}
