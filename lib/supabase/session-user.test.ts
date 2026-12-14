import { describe, expect, it, vi } from "vitest";
import { getSessionUser } from "./session-user";

function fakeClient(result: unknown) {
  return { auth: { getClaims: vi.fn().mockResolvedValue(result) } } as unknown as Parameters<typeof getSessionUser>[0];
}

describe("getSessionUser", () => {
  it("returns the id and email from the verified claims", async () => {
    const client = fakeClient({ data: { claims: { sub: "user-1", email: "a@example.test" } }, error: null });
    await expect(getSessionUser(client)).resolves.toEqual({ id: "user-1", email: "a@example.test" });
  });

  it("returns null email for a token without one", async () => {
    const client = fakeClient({ data: { claims: { sub: "user-1" } }, error: null });
    await expect(getSessionUser(client)).resolves.toEqual({ id: "user-1", email: null });
  });

  it("returns null when nobody is signed in or the token does not verify", async () => {
    await expect(getSessionUser(fakeClient({ data: null, error: null }))).resolves.toBeNull();
    await expect(getSessionUser(fakeClient({ data: null, error: new Error("bad jwt") }))).resolves.toBeNull();
    await expect(getSessionUser(fakeClient({ data: { claims: {} }, error: null }))).resolves.toBeNull();
  });
});
