// PROPONER_SCROLL_ENABLED: the proponer tab opens the "ideas para vos" scroll.
// On unless set to 0 / false / off, so flipping back is one env var (no deploy
// of code). Server-only; read per request.
export function proponerScrollEnabled(env: Record<string, string | undefined> = process.env): boolean {
  const raw = env.PROPONER_SCROLL_ENABLED?.trim().toLowerCase();
  if (!raw) return true;
  return !["0", "false", "off", "no"].includes(raw);
}
