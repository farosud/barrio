import { describe, expect, it } from "vitest";
import { hasProposeEventFormErrors, validateProposeEventForm, type ProposeEventFormInput } from "./validation";

const futureIso = () => {
  const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 16);
};

const baseInput: ProposeEventFormInput = {
  title: "cena de founders",
  type: "casual_meetup",
  locationType: "in_person",
  address: "cowork centro",
  onlineUrl: "",
  startAt: futureIso(),
  maxPeople: "12",
  audience: "everyone",
  repeatWeekly: false,
  checklistCheckedIds: [],
};

describe("validateProposeEventForm", () => {
  it("passes for a valid in-person casual meetup", () => {
    const errors = validateProposeEventForm(baseInput, "member");
    expect(hasProposeEventFormErrors(errors)).toBe(false);
  });

  it("requires a title", () => {
    const errors = validateProposeEventForm({ ...baseInput, title: "  " }, "member");
    expect(errors.title).toBeDefined();
  });

  it("requires a type", () => {
    const errors = validateProposeEventForm({ ...baseInput, type: null }, "member");
    expect(errors.type).toBeDefined();
  });

  it("rejects a start date in the past", () => {
    const errors = validateProposeEventForm({ ...baseInput, startAt: "2020-01-01T10:00" }, "member");
    expect(errors.startAt).toBeDefined();
  });

  it("rejects an empty or invalid max people", () => {
    expect(validateProposeEventForm({ ...baseInput, maxPeople: "" }, "member").maxPeople).toBeDefined();
    expect(validateProposeEventForm({ ...baseInput, maxPeople: "0" }, "member").maxPeople).toBeDefined();
    expect(validateProposeEventForm({ ...baseInput, maxPeople: "10000" }, "member").maxPeople).toBeDefined();
    expect(validateProposeEventForm({ ...baseInput, maxPeople: "6.5" }, "member").maxPeople).toBeDefined();
  });

  it("requires a valid http(s) online_url for online events", () => {
    const online: ProposeEventFormInput = { ...baseInput, locationType: "online", address: "", onlineUrl: "" };
    expect(validateProposeEventForm(online, "member").onlineUrl).toBeDefined();
    expect(
      validateProposeEventForm({ ...online, onlineUrl: "not-a-url" }, "member").onlineUrl,
    ).toBeDefined();
    expect(
      hasProposeEventFormErrors(
        validateProposeEventForm({ ...online, onlineUrl: "https://meet.example/abc" }, "member"),
      ),
    ).toBe(false);
  });

  it("requires both a place and a link for hybrid events", () => {
    const hybrid: ProposeEventFormInput = { ...baseInput, locationType: "hybrid", onlineUrl: "" };
    const errors = validateProposeEventForm(hybrid, "member");
    expect(errors.onlineUrl).toBeDefined();
    expect(
      hasProposeEventFormErrors(
        validateProposeEventForm({ ...hybrid, onlineUrl: "https://meet.example/abc", address: "bar del centro" }, "member"),
      ),
    ).toBe(false);
  });

  it("does not require an address for a purely online event", () => {
    const online: ProposeEventFormInput = {
      ...baseInput,
      locationType: "online",
      address: "",
      onlineUrl: "https://meet.example/abc",
    };
    expect(validateProposeEventForm(online, "member").address).toBeUndefined();
  });

  it("requires the safety checklist for a home event a trusted host proposes", () => {
    const home: ProposeEventFormInput = { ...baseInput, type: "home" };
    expect(validateProposeEventForm(home, "trusted_host").checklistCheckedIds).toBeDefined();
    expect(
      hasProposeEventFormErrors(
        validateProposeEventForm(
          { ...home, checklistCheckedIds: ["address_on_rsvp", "exit_plan", "trusted_contact"] },
          "trusted_host",
        ),
      ),
    ).toBe(false);
  });

  it("does not require the safety checklist for an admin publishing a trip", () => {
    const trip: ProposeEventFormInput = { ...baseInput, type: "trip" };
    expect(validateProposeEventForm(trip, "admin").checklistCheckedIds).toBeUndefined();
  });
});

describe("validateProposeEventForm time zone", () => {
  // 21:00 Mendoza is 00:00 UTC the next day. Entered "now + 1h" in Mendoza wall-clock time
  // must count as the future even when the server (UTC) clock reads three hours ahead.
  const mendozaNow = (offsetHours: number) => {
    const d = new Date(Date.now() + offsetHours * 60 * 60 * 1000 - 3 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  };

  it("reads startAt as wall-clock time in the community zone", () => {
    const soon = validateProposeEventForm({ ...baseInput, startAt: mendozaNow(1) }, "member", "America/Argentina/Mendoza");
    expect(soon.startAt).toBeUndefined();
    const past = validateProposeEventForm({ ...baseInput, startAt: mendozaNow(-1) }, "member", "America/Argentina/Mendoza");
    expect(past.startAt).toBe("elegí una fecha futura");
  });
});

describe("validateProposeEventForm end time (P0G-03)", () => {
  it("accepts no end time", () => {
    expect(validateProposeEventForm({ ...baseInput, endAt: "" }, "member").endAt).toBeUndefined();
  });

  it("accepts an end after the start", () => {
    const start = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    const local = (d: Date) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    const errors = validateProposeEventForm({ ...baseInput, startAt: local(start), endAt: local(end) }, "member");
    expect(errors.endAt).toBeUndefined();
  });

  it("rejects an end before the start", () => {
    const errors = validateProposeEventForm({ ...baseInput, endAt: "2020-01-01T10:00" }, "member");
    expect(errors.endAt).toBe("el fin tiene que ser después del inicio");
  });
});
