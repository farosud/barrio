import { describe, expect, it } from "vitest";
import { hasEditEventFormErrors, validateEditEventForm, type EditEventFormInput } from "./edit-validation";

const futureIso = (daysAhead = 7) => {
  const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 16);
};

const baseInput: EditEventFormInput = {
  title: "cena de founders",
  type: "casual_meetup",
  locationType: "in_person",
  address: "cowork centro",
  onlineUrl: "",
  startAt: futureIso(),
  endAt: "",
  maxPeople: "12",
};

const baseOptions = { currentType: "casual_meetup" as const, hostRole: "member" as const, goingCount: 0 };

describe("validateEditEventForm", () => {
  it("passes for a valid edit with nothing changed", () => {
    const errors = validateEditEventForm(baseInput, baseOptions);
    expect(hasEditEventFormErrors(errors)).toBe(false);
  });

  it("requires a title", () => {
    const errors = validateEditEventForm({ ...baseInput, title: "  " }, baseOptions);
    expect(errors.title).toBeDefined();
  });

  it("rejects a start date in the past", () => {
    const errors = validateEditEventForm({ ...baseInput, startAt: "2020-01-01T10:00" }, baseOptions);
    expect(errors.startAt).toBeDefined();
  });

  it("rejects an end time at or before the start time", () => {
    const start = futureIso(7);
    const errors = validateEditEventForm({ ...baseInput, startAt: start, endAt: start }, baseOptions);
    expect(errors.endAt).toBeDefined();
  });

  it("accepts a valid end time after the start time", () => {
    const start = futureIso(7);
    const end = futureIso(8);
    const errors = validateEditEventForm({ ...baseInput, startAt: start, endAt: end }, baseOptions);
    expect(hasEditEventFormErrors(errors)).toBe(false);
  });

  it("rejects an empty or invalid max people", () => {
    expect(validateEditEventForm({ ...baseInput, maxPeople: "" }, baseOptions).maxPeople).toBeDefined();
    expect(validateEditEventForm({ ...baseInput, maxPeople: "0" }, baseOptions).maxPeople).toBeDefined();
    expect(validateEditEventForm({ ...baseInput, maxPeople: "10000" }, baseOptions).maxPeople).toBeDefined();
  });

  it("refuses lowering max people below the going count", () => {
    const errors = validateEditEventForm({ ...baseInput, maxPeople: "5" }, { ...baseOptions, goingCount: 6 });
    expect(errors.maxPeople).toBeDefined();
  });

  it("allows max people equal to the going count", () => {
    const errors = validateEditEventForm({ ...baseInput, maxPeople: "6" }, { ...baseOptions, goingCount: 6 });
    expect(errors.maxPeople).toBeUndefined();
  });

  it("requires a valid http(s) online_url when switching to online", () => {
    const online: EditEventFormInput = { ...baseInput, locationType: "online", address: "", onlineUrl: "" };
    expect(validateEditEventForm(online, baseOptions).onlineUrl).toBeDefined();
    expect(
      hasEditEventFormErrors(
        validateEditEventForm({ ...online, onlineUrl: "https://meet.example/abc" }, baseOptions),
      ),
    ).toBe(false);
  });

  it("does not require an address for a purely online event", () => {
    const online: EditEventFormInput = { ...baseInput, locationType: "online", address: "", onlineUrl: "https://meet.example/abc" };
    expect(validateEditEventForm(online, baseOptions).address).toBeUndefined();
  });

  it("blocks changing to a type the host's role cannot propose", () => {
    const errors = validateEditEventForm({ ...baseInput, type: "home" }, { ...baseOptions, hostRole: "member" });
    expect(errors.type).toBeDefined();
  });

  it("does not re-check the type when it hasn't changed, even if the host's role no longer allows it", () => {
    const errors = validateEditEventForm(
      { ...baseInput, type: "home" },
      { currentType: "home", hostRole: "member", goingCount: 0 },
    );
    expect(errors.type).toBeUndefined();
  });

  it("allows changing to a type the host's role can propose", () => {
    const errors = validateEditEventForm({ ...baseInput, type: "workshop" }, { ...baseOptions, hostRole: "organizer" });
    expect(errors.type).toBeUndefined();
  });
});

describe("validateEditEventForm time zone", () => {
  it("reads startAt and endAt in the community zone", () => {
    const mendozaWall = (offsetHours: number) =>
      new Date(Date.now() + offsetHours * 60 * 60 * 1000 - 3 * 60 * 60 * 1000).toISOString().slice(0, 16);
    const options = { ...baseOptions, timeZone: "America/Argentina/Mendoza" };
    expect(validateEditEventForm({ ...baseInput, startAt: mendozaWall(1) }, options).startAt).toBeUndefined();
    expect(validateEditEventForm({ ...baseInput, startAt: mendozaWall(-1) }, options).startAt).toBe("elegí una fecha futura");
    expect(
      validateEditEventForm({ ...baseInput, startAt: mendozaWall(2), endAt: mendozaWall(1) }, options).endAt,
    ).toBe("el fin tiene que ser después del inicio");
  });
});

