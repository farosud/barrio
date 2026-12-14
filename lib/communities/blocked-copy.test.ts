import { describe, expect, it } from "vitest";
import { blockedMessage } from "./blocked-copy";

describe("blockedMessage", () => {
  it("tells a suspended person until when", () => {
    expect(blockedMessage("suspended", "Club", "21 de dic")).toBe(
      "tu acceso a Club está suspendido hasta el 21 de dic. mientras tanto no podés ver los planes ni sumarte de nuevo.",
    );
  });

  it("tells a removed person they are out, and offers no way to rejoin by themself", () => {
    const message = blockedMessage("removed", "Club");
    expect(message).toContain("ya no formás parte de Club");
    expect(message).not.toContain("sumarme");
  });
});
