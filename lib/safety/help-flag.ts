// "necesito ayuda" hidden for now (Emi, 14 Dec 2026). The help card on the
// plan page, the /c/[slug]/events/[eventId]/ayuda screen and the action that
// sends the notice stay in the code, but only show when the server-side
// HELP_BUTTON_ENABLED is exactly "true". Unset (the default) means hidden:
// no card, and the screen answers 404. Server-side on purpose, so turning it
// back on is an env change and a restart, not a rebuild of browser code.
export function isHelpButtonEnabled(): boolean {
  return process.env.HELP_BUTTON_ENABLED === "true";
}
