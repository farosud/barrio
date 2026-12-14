import { describe, expect, it } from "vitest";
import { parseInviteInput } from "./parse-invite-input";

describe("parseInviteInput", () => {
  it("reads the code out of an invite link", () => {
    expect(parseInviteInput("https://barrio-seven.vercel.app/invite/AB12CD34EF")).toEqual({ kind: "invite", code: "AB12CD34EF" });
    expect(parseInviteInput("  barrio-seven.vercel.app/invite/AB12CD34EF?x=1 ")).toEqual({ kind: "invite", code: "AB12CD34EF" });
  });

  it("accepts a bare code and upper-cases a generated one", () => {
    expect(parseInviteInput("ab12cd34ef")).toEqual({ kind: "invite", code: "AB12CD34EF" });
    expect(parseInviteInput("AB12CD34EF")).toEqual({ kind: "invite", code: "AB12CD34EF" });
  });

  it("points a community link at its join page", () => {
    expect(parseInviteInput("https://barrio-seven.vercel.app/c/sofia-club/unirme")).toEqual({ kind: "community", slug: "sofia-club" });
    expect(parseInviteInput("https://barrio-seven.vercel.app/c/faro")).toEqual({ kind: "community", slug: "faro" });
  });

  it("rejects empty text, other sites and junk", () => {
    expect(parseInviteInput("")).toBeNull();
    expect(parseInviteInput("   ")).toBeNull();
    expect(parseInviteInput("https://example.test/algo")).toBeNull();
    expect(parseInviteInput("hola, quiero entrar")).toBeNull();
    expect(parseInviteInput("abc")).toBeNull();
  });
});
