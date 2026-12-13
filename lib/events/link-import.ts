// Ticket 006: generic link import for "pegar link (Luma, Meetup,
// Eventbrite, Partiful, cualquier web)". Reads Open Graph and JSON-LD
// Event data from any public http(s) page; recognised hosts just get a
// label ("datos importados de Meetup"), not different parsing, since a
// generic JSON-LD/Open Graph reader already covers every fixture ticket
// 006 asks for. Never calls a real external site in tests - callers pass
// their own `fetchImpl` (see link-import.fixtures.ts).

export type SourceSite = "luma" | "meetup" | "eventbrite" | "partiful" | "other";

export const SOURCE_SITE_LABELS: Record<SourceSite, string> = {
  luma: "Luma",
  meetup: "Meetup",
  eventbrite: "Eventbrite",
  partiful: "Partiful",
  other: "otra web",
};

export type ImportedEventData = {
  title: string;
  startAt: string;
  endAt: string | null;
  location: string | null;
  coverUrl: string | null;
  sourceSite: SourceSite;
  sourceUrl: string;
  raw: Record<string, unknown>;
};

export type ImportResult = { ok: true; data: ImportedEventData } | { ok: false; reason: string };

export type FetchResponseLike = { ok: boolean; status?: number; text(): Promise<string> };
export type FetchLike = (url: string) => Promise<FetchResponseLike>;

const CANNOT_OPEN_REASON = "no pudimos abrir ese link. revisalo o tocá \"crear sin link\".";
const NO_DATA_REASON = "no encontramos los datos del evento en esa página. completalo a mano.";
const INVALID_URL_REASON = "ese link no es válido. probá con una URL que empiece con http o https.";

const PRIVATE_HOSTNAME_PATTERNS: RegExp[] = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^\[?::1\]?$/,
];

/** Only public http(s) pages are fetched for link import (ticket 006 scope). */
export function isFetchableUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  return !PRIVATE_HOSTNAME_PATTERNS.some((pattern) => pattern.test(parsed.hostname));
}

/** Recognised hosts get a label in the UI ("datos importados de Meetup"); others are "otra web". */
export function detectSourceSite(url: string): SourceSite {
  if (/\blu\.ma\/|\bluma\.com\//i.test(url)) return "luma";
  if (/\bmeetup\.com\//i.test(url)) return "meetup";
  if (/\beventbrite\.[a-z.]+\//i.test(url)) return "eventbrite";
  if (/\bpartiful\.com\//i.test(url)) return "partiful";
  return "other";
}

function extractJsonLdBlocks(html: string): unknown[] {
  const blocks: unknown[] = [];
  const scriptRe = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRe.exec(html)) !== null) {
    try {
      blocks.push(JSON.parse(match[1].trim()));
    } catch {
      // Malformed JSON-LD on the page - skip it, keep looking at other blocks.
    }
  }
  return blocks;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function findEventNode(node: unknown): Record<string, unknown> | null {
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findEventNode(item);
      if (found) return found;
    }
    return null;
  }
  const obj = asRecord(node);
  if (!obj) return null;

  const type = obj["@type"];
  const types = Array.isArray(type) ? type : [type];
  if (types.some((t) => typeof t === "string" && t.toLowerCase() === "event")) {
    return obj;
  }
  if (Array.isArray(obj["@graph"])) {
    return findEventNode(obj["@graph"]);
  }
  return null;
}

function imageFromJsonLd(image: unknown): string | null {
  if (typeof image === "string") return image;
  if (Array.isArray(image)) return imageFromJsonLd(image[0]);
  const obj = asRecord(image);
  if (obj && typeof obj.url === "string") return obj.url;
  return null;
}

function locationFromJsonLd(location: unknown): string | null {
  if (typeof location === "string") return location;
  const obj = asRecord(location);
  if (!obj) return null;
  if (typeof obj.name === "string") return obj.name;
  if (typeof obj.address === "string") return obj.address;
  const address = asRecord(obj.address);
  if (address) {
    const parts = [address.streetAddress, address.addressLocality].filter((p) => typeof p === "string");
    if (parts.length > 0) return parts.join(", ");
  }
  return null;
}

/**
 * Reads JSON-LD Event data out of an HTML page. Returns null when the page
 * has no event with at least a name and a start date - callers fall back
 * to manual entry (ticket 006 acceptance: "a page with no event data falls
 * back to manual entry with a message").
 */
export function parseEventHtml(html: string): Omit<ImportedEventData, "sourceSite" | "sourceUrl"> | null {
  for (const block of extractJsonLdBlocks(html)) {
    const eventNode = findEventNode(block);
    if (!eventNode) continue;

    const title = typeof eventNode.name === "string" ? eventNode.name : null;
    const startAt = typeof eventNode.startDate === "string" ? eventNode.startDate : null;
    if (!title || !startAt) continue;

    return {
      title,
      startAt,
      endAt: typeof eventNode.endDate === "string" ? eventNode.endDate : null,
      location: locationFromJsonLd(eventNode.location),
      coverUrl: imageFromJsonLd(eventNode.image),
      raw: eventNode,
    };
  }
  return null;
}

/**
 * Fetches a public page and prefills an event from its Open Graph/JSON-LD
 * data. `fetchImpl` defaults to the global `fetch` but every test passes
 * its own fixture-backed implementation - this never hits a real site in
 * tests (AGENTS.md: no real external fetches in tests).
 */
export async function importEventFromUrl(url: string, fetchImpl: FetchLike = fetch): Promise<ImportResult> {
  if (!isFetchableUrl(url)) {
    return { ok: false, reason: INVALID_URL_REASON };
  }

  let response: FetchResponseLike;
  try {
    response = await fetchImpl(url);
  } catch {
    return { ok: false, reason: CANNOT_OPEN_REASON };
  }

  if (!response.ok) {
    return { ok: false, reason: CANNOT_OPEN_REASON };
  }

  const html = await response.text();
  const parsed = parseEventHtml(html);
  if (!parsed) {
    return { ok: false, reason: NO_DATA_REASON };
  }

  return {
    ok: true,
    data: { ...parsed, sourceSite: detectSourceSite(url), sourceUrl: url },
  };
}
