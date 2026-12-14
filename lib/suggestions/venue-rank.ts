// Rule-based venue quality, in one place so it's easy to tune (VENUE_QUALITY in
// config.ts). Well-rated venues with enough reviews rank ahead of the rest;
// category mixing is the dealer's diversity rule (deal.ts diversify()).
import { VENUE_QUALITY as Q } from "./config";
import type { VenueInput } from "./types";

export function venueQualityBoost(venue: Pick<VenueInput, "rating" | "ratingCount">): number {
  const rating = venue.rating ?? 0;
  const reviews = venue.ratingCount ?? 0;
  if (rating >= Q.topRating && reviews >= Q.topMinReviews) return Q.topBoost;
  if (rating >= Q.goodRating && reviews >= Q.goodMinReviews) return Q.goodBoost;
  return 0;
}
