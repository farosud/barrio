import { describe, expect, it } from "vitest";
import { cancellableSeriesDates, type SeriesDate } from "./series";

const NOW = new Date("2026-12-20T12:00:00Z");
const date = (id: string, startAt: string, status: SeriesDate["status"]): SeriesDate => ({ id, startAt, status });

describe("cancellableSeriesDates", () => {
  it("keeps only the upcoming dates that are still pending or published", () => {
    const dates = [
      date("past", "2026-12-15T22:00:00Z", "published"),
      date("next", "2026-12-22T22:00:00Z", "published"),
      date("pending", "2026-12-29T22:00:00Z", "pending_approval"),
      date("done", "2027-01-05T22:00:00Z", "cancelled"),
      date("no", "2027-01-12T22:00:00Z", "rejected"),
    ];
    expect(cancellableSeriesDates(dates, NOW).map((d) => d.id)).toEqual(["next", "pending"]);
  });

  it("is empty when the whole series is over", () => {
    expect(cancellableSeriesDates([date("past", "2026-12-15T22:00:00Z", "published")], NOW)).toEqual([]);
  });
});
