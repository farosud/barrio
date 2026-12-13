import type { EventType } from "@/lib/policy";

/**
 * Ticket 008 acceptance: "at most 2 cards of the same type in the top 5."
 * Walks the already-ranked list filling the first `window` slots while
 * skipping anything that would put a third of the same type in that
 * window; everything skipped (or already past the window) is appended
 * afterward in its original relative order, so nothing is dropped, only
 * reordered.
 */
export function applyTypeDiversity<T extends { type: EventType }>(ranked: T[], window = 5, maxPerType = 2): T[] {
  const top: T[] = [];
  const overflow: T[] = [];
  const countByType = new Map<EventType, number>();

  for (const item of ranked) {
    if (top.length >= window) {
      overflow.push(item);
      continue;
    }
    const count = countByType.get(item.type) ?? 0;
    if (count >= maxPerType) {
      overflow.push(item);
      continue;
    }
    top.push(item);
    countByType.set(item.type, count + 1);
  }

  return [...top, ...overflow];
}
