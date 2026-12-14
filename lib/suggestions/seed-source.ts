// Seed VenueSource: invented Mendoza-flavoured venues for local, preview and
// tests. Every name ends in "(demo)"; no real business, address or photo.
// A real provider adapter implements the same VenueSource (spec PR 10).
import seed from "./seed/venues.json";
import type { VenueCategory, VenueInput, VenueQuery, VenueSource } from "./types";

type SeedVenue = { ref: string; name: string; neighborhood: string; categories: string[]; color: string; capacityHint: number | null };

export const SEED_CITY = "Mendoza";

export const SEED_VENUES: readonly VenueInput[] = (seed.venues as SeedVenue[]).map((v) => ({
  source: "seed",
  sourceRef: v.ref,
  name: v.name,
  neighborhood: v.neighborhood,
  city: SEED_CITY,
  categories: v.categories as VenueCategory[],
  photo: null,
  color: v.color,
  capacityHint: v.capacityHint,
  rating: null,
  ratingCount: null,
}));

export class SeedVenueSource implements VenueSource {
  readonly id = "seed";
  constructor(private readonly venues: readonly VenueInput[] = SEED_VENUES) {}

  async listForCity(query: VenueQuery): Promise<{ venues: VenueInput[]; next?: string }> {
    const city = query.city.trim().toLowerCase();
    const wanted = query.categories && query.categories.length > 0 ? new Set(query.categories) : null;
    const matching = this.venues.filter(
      (v) => v.city.toLowerCase() === city && (!wanted || v.categories.some((c) => wanted.has(c))),
    );
    const start = query.cursor ? Number.parseInt(query.cursor, 10) || 0 : 0;
    const page = matching.slice(start, start + query.limit);
    const end = start + page.length;
    return end < matching.length ? { venues: page, next: String(end) } : { venues: page };
  }
}
