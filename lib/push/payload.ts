// Builds what a device shows for one notice (ticket 024). Pure.
//
// The text is the inbox's own title for that notice (describeNotice(),
// lib/notifications/inbox.ts), so a push and /avisos always say the same
// thing. Only the title: the inbox's second line can carry a reviewer's or
// a host's note, and a push shows on a lock screen. An announcement's text
// is never in the notice at all (ticket 025), so its push is the generic
// "aviso de quien organiza ...".
import { describeNotice } from "../notifications/inbox";
import type { PendingPush, PushPayload } from "./types";

export const PUSH_TITLE = "barrio";
export const PUSH_FALLBACK_URL = "/avisos";
export const PUSH_BODY_MAX_LENGTH = 140;

function clip(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > PUSH_BODY_MAX_LENGTH ? `${clean.slice(0, PUSH_BODY_MAX_LENGTH - 1)}…` : clean;
}

/**
 * `event` is null when the member can't read the event any more (or the
 * notice has none): the push then links to the inbox, the same way the
 * inbox itself shows that notice without a link. The plan's name still
 * comes from the notice's own payload title when it has one, exactly as
 * in the inbox.
 */
export function buildPushPayload(pending: Pick<PendingPush, "notificationId" | "type" | "payload" | "event">): PushPayload {
  const view = describeNotice({ type: pending.type, payload: pending.payload }, pending.event);
  return {
    title: PUSH_TITLE,
    body: clip(view.title),
    url: view.href ?? PUSH_FALLBACK_URL,
    tag: pending.notificationId,
  };
}
