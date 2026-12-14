// Card events from the ideas screen (spec section 7): seen, dismiss, iría.
// POST /api/c/[slug]/suggestions/events { events: [{ id, kind, reason? }] }

export const CLIENT_EVENT_KINDS = ["seen", "dismiss", "iria_on", "iria_off"] as const;
export type ClientEventKind = (typeof CLIENT_EVENT_KINDS)[number];
export const DISMISS_REASONS = ["venue", "type", "day", "been"] as const;
export type DismissReasonCode = (typeof DISMISS_REASONS)[number];

export type ClientEvent = { id: string; kind: ClientEventKind; reason?: DismissReasonCode | null };

export const MAX_EVENTS_PER_BATCH = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Validates a batch; null when anything is off. Duplicate "seen" rows collapse to one. */
export function parseEventBatch(body: unknown): ClientEvent[] | null {
  if (!body || typeof body !== "object") return null;
  const list = (body as { events?: unknown }).events;
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_EVENTS_PER_BATCH) return null;
  const out: ClientEvent[] = [];
  const seen = new Set<string>();
  for (const raw of list) {
    if (!raw || typeof raw !== "object") return null;
    const { id, kind, reason } = raw as Record<string, unknown>;
    if (typeof id !== "string" || !UUID.test(id)) return null;
    if (!CLIENT_EVENT_KINDS.includes(kind as ClientEventKind)) return null;
    if (reason !== undefined && reason !== null) {
      if (kind !== "dismiss" || !DISMISS_REASONS.includes(reason as DismissReasonCode)) return null;
    }
    if (kind === "seen") {
      if (seen.has(id)) continue;
      seen.add(id);
    }
    out.push({ id, kind: kind as ClientEventKind, reason: (reason as DismissReasonCode | null | undefined) ?? null });
  }
  return out;
}

/** Sends a batch; with beacon=true it survives the page closing (fire and forget). */
export async function postEvents(slug: string, events: ClientEvent[], beacon = false): Promise<boolean> {
  if (events.length === 0) return true;
  const url = `/api/c/${slug}/suggestions/events`;
  const body = JSON.stringify({ events });
  if (beacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
    return navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
  }
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true });
    return res.ok;
  } catch {
    return false;
  }
}
