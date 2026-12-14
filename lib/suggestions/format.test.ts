import { describe, expect, it } from "vitest";
import { proponerScrollEnabled } from "./flag";
import { factsLine, interestLine, personas } from "./format";

describe("proponerScrollEnabled", () => {
  it("is on unless turned off", () => {
    expect(proponerScrollEnabled({})).toBe(true);
    expect(proponerScrollEnabled({ PROPONER_SCROLL_ENABLED: "" })).toBe(true);
    expect(proponerScrollEnabled({ PROPONER_SCROLL_ENABLED: "true" })).toBe(true);
    for (const off of ["0", "false", "OFF", " no "]) expect(proponerScrollEnabled({ PROPONER_SCROLL_ENABLED: off })).toBe(false);
  });
});

describe("card copy", () => {
  it("pluralizes and builds the facts line", () => {
    expect(personas(1)).toBe("1 persona");
    expect(factsLine({ capacity: 8, weekday: 5, time: "19:30", type: "dinner" })).toBe("8 personas · vie 19:30 · cena");
  });
  it("shows interest as counts only", () => {
    expect(interestLine({ count: 0, mine: false }, "Faro")).toBeNull();
    expect(interestLine({ count: 1, mine: false }, "Faro")).toBeNull();
    expect(interestLine({ count: 1, mine: true }, "Faro")).toBe("vos irías");
    expect(interestLine({ count: 2, mine: true }, "Faro")).toBe("vos y 1 persona más irían");
    expect(interestLine({ count: 7, mine: false }, "Faro")).toBe("7 personas de Faro irían");
  });
});
