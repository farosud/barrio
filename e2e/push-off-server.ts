// Ticket 024: the e2e run's second dev server, the same app with web push
// OFF (the default). Shared by playwright.config.ts, which starts it, and
// e2e/push.spec.ts, which checks the "not enabled in this environment"
// state on it. Same host as the main server (127.0.0.1), so a session
// started there is valid here too.
export const PUSH_OFF_PORT = 3101;
export const PUSH_OFF_BASE_URL = `http://127.0.0.1:${PUSH_OFF_PORT}`;
