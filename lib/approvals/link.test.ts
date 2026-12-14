import { describe, expect, it } from "vitest";
import { httpUrlOrNull, linkLabel } from "./link";

describe("queue links", () => {
  it("only accepts http and https", () => {
    expect(httpUrlOrNull("https://lu.ma/abc")).toBe("https://lu.ma/abc");
    expect(httpUrlOrNull("javascript:alert(1)")).toBeNull();
    expect(httpUrlOrNull("no es un link")).toBeNull();
    expect(httpUrlOrNull(null)).toBeNull();
  });

  it("shortens a link for display", () => {
    expect(linkLabel("https://www.lu.ma/abc")).toBe("lu.ma/abc");
    expect(linkLabel("https://meet.google.com/")).toBe("meet.google.com");
    expect(linkLabel("javascript:alert(1)")).toBe("");
  });
});
