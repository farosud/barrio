import { describe, expect, it } from "vitest";
import { isUuid } from "./ids";

describe("isUuid", () => {
  it("accepts a uuid in either case", () => {
    expect(isUuid("d6e4aa5e-92ce-42ac-864b-42735ca2c223")).toBe(true);
    expect(isUuid("D6E4AA5E-92CE-42AC-864B-42735CA2C223")).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(isUuid("")).toBe(false);
    expect(isUuid("d6e4aa5e-92ce-42ac-864b-42735ca2c223 ")).toBe(false);
    expect(isUuid("d6e4aa5e92ce42ac864b42735ca2c223")).toBe(false);
  });
});
