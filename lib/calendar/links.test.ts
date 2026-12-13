import { describe, expect, it } from "vitest";
import { appleCalendarUrl, googleCalendarUrl } from "./links";

describe("googleCalendarUrl", () => {
  const base = {
    title: "asado en lo de javi",
    startAt: "2026-12-20T18:00:00Z",
    endAt: "2026-12-20T21:00:00Z",
  };

  it("builds a calendar.google.com TEMPLATE link with the right dates", () => {
    const url = googleCalendarUrl(base);
    expect(url.startsWith("https://calendar.google.com/calendar/render?")).toBe(true);
    const params = new URL(url).searchParams;
    expect(params.get("action")).toBe("TEMPLATE");
    expect(params.get("text")).toBe("asado en lo de javi");
    expect(params.get("dates")).toBe("20261220T180000Z/20261220T210000Z");
  });

  it("includes details and location only when given", () => {
    const withExtras = googleCalendarUrl({ ...base, description: "traer algo para compartir", locationLabel: "mendoza 123" });
    const params = new URL(withExtras).searchParams;
    expect(params.get("details")).toBe("traer algo para compartir");
    expect(params.get("location")).toBe("mendoza 123");

    const withoutExtras = new URL(googleCalendarUrl(base)).searchParams;
    expect(withoutExtras.has("details")).toBe(false);
    expect(withoutExtras.has("location")).toBe(false);
  });
});

describe("appleCalendarUrl", () => {
  it("is just the .ics download url - Apple Calendar has no separate template scheme", () => {
    expect(appleCalendarUrl("https://barrio.local/c/faro/events/1/calendar.ics")).toBe(
      "https://barrio.local/c/faro/events/1/calendar.ics",
    );
  });
});
