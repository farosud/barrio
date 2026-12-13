// The private per-member ICS feed token (ticket 010): generated and hashed
// here in TypeScript (Node's crypto, easy to unit test), never in SQL -
// supabase/migrations/20261213070002_ticket010_calendar_feed.sql only ever
// receives and stores the hash. The plaintext is shown exactly once, right
// after generateCalendarToken() is called, and is never persisted anywhere.
import { createHash, randomBytes } from "node:crypto";

/** 256 bits of entropy, hex-encoded - high enough that the feed route can authenticate by this value alone, with no session. */
export function generateCalendarToken(): string {
  return randomBytes(32).toString("hex");
}

/** sha-256 hex digest - what actually gets stored in calendar_feed_tokens.token_hash. */
export function hashCalendarToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** The literal URL shape ticket 010 asks for - a dynamic Next.js route segment just captures "<token>.ics" as one string; this is where that gets built/parsed. */
export function calendarFeedUrl(origin: string, token: string): string {
  return `${origin}/calendar/${token}.ics`;
}

/** Strips the trailing ".ics" a request's [token] route param carries - see app/calendar/[token]/route.ts. */
export function stripIcsExtension(routeParam: string): string {
  return routeParam.endsWith(".ics") ? routeParam.slice(0, -4) : routeParam;
}
