// DB VenueSource: reads public.venues (RLS: any signed-in user can read).
// When real venues are loaded (any source other than "seed"), the invented
// demo venues are left out, so the deck shows real places only.
import type { createClient } from "@/lib/supabase/server";
import type { VenueCategory, VenueInput, VenueQuery, VenueSource } from "./types";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type VenueRow = {
  source: string;
  source_ref: string;
  name: string;
  neighborhood: string | null;
  city: string;
  categories: string[] | null;
  photo_urls: string[] | null;
  photo_credit: string | null;
  photo_color: string | null;
  capacity_hint: number | null;
  rating: number | string | null;
  rating_count: number | null;
};

const DEFAULT_COLOR = "#2a2a2e";

export function venueFromRow(row: VenueRow): VenueInput {
  const src = (row.photo_urls ?? []).find((u) => u.startsWith("https://")) ?? null;
  const color = row.photo_color ?? DEFAULT_COLOR;
  return {
    source: row.source,
    sourceRef: row.source_ref,
    name: row.name,
    neighborhood: row.neighborhood ?? "",
    city: row.city,
    categories: (row.categories ?? []) as VenueCategory[],
    photo: src ? { src, color, credit: row.photo_credit } : null,
    color,
    capacityHint: row.capacity_hint,
    rating: row.rating === null ? null : Number(row.rating),
    ratingCount: row.rating_count,
  };
}

/** Real venues win over the invented seed ones once any are loaded. */
export function preferReal(rows: readonly VenueRow[]): VenueRow[] {
  return rows.some((r) => r.source !== "seed") ? rows.filter((r) => r.source !== "seed") : [...rows];
}

export class DbVenueSource implements VenueSource {
  readonly id = "db";
  constructor(private readonly supabase: SupabaseServerClient) {}

  async listForCity(query: VenueQuery): Promise<{ venues: VenueInput[]; next?: string }> {
    let q = this.supabase
      .from("venues")
      .select("source, source_ref, name, neighborhood, city, categories, photo_urls, photo_credit, photo_color, capacity_hint, rating, rating_count")
      .ilike("city", query.city.trim())
      .is("retired_at", null)
      .order("source_ref")
      .limit(query.limit);
    if (query.categories && query.categories.length > 0) q = q.overlaps("categories", [...query.categories]);
    const { data, error } = await q;
    if (error) throw new Error("venues: " + error.message);
    return { venues: preferReal((data ?? []) as VenueRow[]).map(venueFromRow) };
  }
}
