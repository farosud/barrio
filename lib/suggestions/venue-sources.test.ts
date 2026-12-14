import { describe, expect, it } from "vitest";
import { preferReal, venueFromRow, type VenueRow } from "./db-source";
import { venueQualityBoost } from "./venue-rank";
import { VENUE_QUALITY } from "./config";

const row = (over: Partial<VenueRow> = {}): VenueRow => ({
  source: "google",
  source_ref: "faro-test-001",
  name: "Café de Prueba",
  neighborhood: null,
  city: "Mendoza",
  categories: ["cafe"],
  photo_urls: [],
  photo_credit: null,
  photo_color: null,
  capacity_hint: null,
  rating: null,
  rating_count: null,
  ...over,
});

describe("venue quality", () => {
  it("puts well-rated places with enough reviews first", () => {
    expect(venueQualityBoost({ rating: 4.6, ratingCount: 300 })).toBe(VENUE_QUALITY.topBoost);
    expect(venueQualityBoost({ rating: 4.8, ratingCount: 12 })).toBe(0);
    expect(venueQualityBoost({ rating: 4.1, ratingCount: 40 })).toBe(VENUE_QUALITY.goodBoost);
    expect(venueQualityBoost({ rating: null, ratingCount: null })).toBe(0);
  });
});

describe("db venues", () => {
  it("hide the demo venues once real ones are loaded", () => {
    expect(preferReal([row({ source: "seed" }), row()]).map((r) => r.source)).toEqual(["google"]);
    expect(preferReal([row({ source: "seed" })]).map((r) => r.source)).toEqual(["seed"]);
  });

  it("use only https photo URLs and keep the rating numeric", () => {
    const v = venueFromRow(row({ photo_urls: ["http://x.test/a.jpg", "https://x.test/b.jpg"], rating: "4.5", rating_count: 90 }));
    expect(v.photo?.src).toBe("https://x.test/b.jpg");
    expect(v.rating).toBe(4.5);
    expect(venueFromRow(row()).photo).toBeNull();
  });
});
