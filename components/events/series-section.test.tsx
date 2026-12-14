import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SeriesDate } from "@/lib/events/series";
import { SeriesSection } from "./series-section";

vi.mock("@/lib/events/series-actions", () => ({ cancelSeriesFormAction: vi.fn() }));

const NOW = new Date("2026-12-14T12:00:00Z");

function dates(statuses: SeriesDate["status"][]): SeriesDate[] {
  return statuses.map((status, i) => ({ id: "ev-" + i, startAt: new Date(NOW.getTime() + (i + 1) * 7 * 86_400_000).toISOString(), status }));
}

function renderSeries(list: SeriesDate[]) {
  return render(<SeriesSection slug="faro" eventId="ev-0" timeZone="America/Argentina/Mendoza" dates={list} canManage now={NOW} />);
}

describe("SeriesSection", () => {
  it("renders nothing for a plan that is not part of a series", () => {
    const { container } = renderSeries(dates(["published"]));
    expect(container.firstChild).toBeNull();
  });

  it("starts closed, so the host controls below it stay near the top of the page", () => {
    renderSeries(dates(["published", "published", "published"]));
    expect(screen.getByText("serie semanal · 3 fechas")).toBeTruthy();
    expect(screen.getByTestId("series").querySelector("details")?.open).toBe(false);
  });

  it("starts open when a date was cancelled, so it is not hidden", () => {
    renderSeries(dates(["published", "cancelled", "published"]));
    expect(screen.getByTestId("series").querySelector("details")?.open).toBe(true);
  });
});
