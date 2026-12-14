import type { LocationType } from "@/lib/policy";
import { applyTypeDiversity } from "./diversity";

export type FormatFilter = "todos" | "presencial" | "online";

export function parseFormatFilter(value: string | null | undefined): FormatFilter {
  return value === "presencial" || value === "online" ? value : "todos";
}

/** "Online" shows online and hybrid; "presencial" shows in-person and hybrid; "todos" shows everything (ticket 008). */
export function matchesFormatFilter(locationType: LocationType, filter: FormatFilter): boolean {
  if (filter === "todos") return true;
  if (filter === "online") return locationType === "online" || locationType === "hybrid";
  return locationType === "in_person" || locationType === "hybrid";
}

/**
 * The plans one format chip shows, in the same order the server used to return
 * when it filtered before ranking: keep the format's plans from the ranked week,
 * then apply the "at most 2 of the same type in the top 5" rule to that list.
 * `ranked` must be in ranked order, before diversity.
 */
export function selectFormat<T extends { type: Parameters<typeof applyTypeDiversity>[0][number]["type"]; locationType: LocationType }>(
  ranked: readonly T[],
  filter: FormatFilter,
): T[] {
  return applyTypeDiversity(ranked.filter((event) => matchesFormatFilter(event.locationType, filter)));
}

/** "/c/{slug}" with only the filters that are set, the same URLs the feed's links used to point at. */
export function feedHref(slug: string, format: FormatFilter, day: string | undefined): string {
  const params = new URLSearchParams();
  if (format !== "todos") params.set("format", format);
  if (day) params.set("day", day);
  const qs = params.toString();
  return "/c/" + slug + (qs ? "?" + qs : "");
}
