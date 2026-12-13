import { describe, expect, it } from "vitest";
import { detectSourceSite, importEventFromUrl, isFetchableUrl } from "./link-import";
import { FIXTURE_URLS, fixtureFetch } from "./link-import.fixtures";

describe("isFetchableUrl", () => {
  it("accepts public http(s) urls", () => {
    expect(isFetchableUrl("https://lu.ma/demo")).toBe(true);
    expect(isFetchableUrl("http://example.com/evento")).toBe(true);
  });

  it("rejects non-http(s) protocols", () => {
    expect(isFetchableUrl("ftp://example.com/evento")).toBe(false);
    expect(isFetchableUrl("javascript:alert(1)")).toBe(false);
    expect(isFetchableUrl("not a url")).toBe(false);
  });

  it("rejects private/local hosts", () => {
    expect(isFetchableUrl("http://localhost:3000/evento")).toBe(false);
    expect(isFetchableUrl("http://127.0.0.1/evento")).toBe(false);
    expect(isFetchableUrl("http://192.168.1.5/evento")).toBe(false);
    expect(isFetchableUrl("http://10.0.0.5/evento")).toBe(false);
  });
});

describe("detectSourceSite", () => {
  it("recognises Luma, Meetup, Eventbrite and Partiful links", () => {
    expect(detectSourceSite(FIXTURE_URLS.luma)).toBe("luma");
    expect(detectSourceSite(FIXTURE_URLS.meetup)).toBe("meetup");
    expect(detectSourceSite(FIXTURE_URLS.eventbrite)).toBe("eventbrite");
    expect(detectSourceSite(FIXTURE_URLS.partiful)).toBe("partiful");
  });

  it("labels any other site as other", () => {
    expect(detectSourceSite(FIXTURE_URLS.genericJsonLd)).toBe("other");
  });
});

describe("importEventFromUrl", () => {
  it("imports from a Luma fixture", async () => {
    const result = await importEventFromUrl(FIXTURE_URLS.luma, fixtureFetch);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.title).toBe("demo pitch night");
    expect(result.data.startAt).toBe("2027-01-15T20:00:00-03:00");
    expect(result.data.location).toBe("Luma HQ");
    expect(result.data.coverUrl).toBe("https://images.lu.ma/demo-pitch-night.jpg");
    expect(result.data.sourceSite).toBe("luma");
    expect(result.data.sourceUrl).toBe(FIXTURE_URLS.luma);
  });

  it("imports from a Meetup fixture", async () => {
    const result = await importEventFromUrl(FIXTURE_URLS.meetup, fixtureFetch);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.title).toBe("corredores de faro: 10k del sábado");
    expect(result.data.location).toBe("Parque General San Martín");
    expect(result.data.sourceSite).toBe("meetup");
  });

  it("imports from an Eventbrite fixture, reading a street address and an image array", async () => {
    const result = await importEventFromUrl(FIXTURE_URLS.eventbrite, fixtureFetch);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.title).toBe("cena de founders");
    expect(result.data.location).toBe("Av. Las Heras 1234, Mendoza");
    expect(result.data.coverUrl).toBe("https://img.evbuc.com/demo-cena.jpg");
    expect(result.data.sourceSite).toBe("eventbrite");
  });

  it("imports from a Partiful fixture with a plain string location", async () => {
    const result = await importEventFromUrl(FIXTURE_URLS.partiful, fixtureFetch);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.title).toBe("asado de los viernes");
    expect(result.data.location).toBe("cowork centro");
    expect(result.data.sourceSite).toBe("partiful");
  });

  it("imports from a generic page using JSON-LD's @graph shape, labelled as another site", async () => {
    const result = await importEventFromUrl(FIXTURE_URLS.genericJsonLd, fixtureFetch);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.title).toBe("asado de verano");
    expect(result.data.sourceSite).toBe("other");
  });

  it("keeps the source url even after a successful import", async () => {
    const result = await importEventFromUrl(FIXTURE_URLS.luma, fixtureFetch);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.sourceUrl).toBe(FIXTURE_URLS.luma);
  });

  it("falls back to manual entry with a message when a page has no event data", async () => {
    const result = await importEventFromUrl(FIXTURE_URLS.noEventData, fixtureFetch);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason.length).toBeGreaterThan(0);
  });

  it("falls back to manual entry with a message when the page can't be fetched", async () => {
    const result = await importEventFromUrl(FIXTURE_URLS.notFound, fixtureFetch);
    expect(result.ok).toBe(false);
  });

  it("refuses to import from a non-http(s) or private url without ever calling fetch", async () => {
    let called = false;
    const spyFetch = async () => {
      called = true;
      return { ok: true, text: async () => "" };
    };
    const result = await importEventFromUrl("http://localhost:3000/evento", spyFetch);
    expect(result.ok).toBe(false);
    expect(called).toBe(false);
  });
});
