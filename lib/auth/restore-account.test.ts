import { describe, expect, it } from "vitest";
import { restoreAccountIfPending } from "./service";

function fakeSupabase(result: { data: unknown; error: Error | null }) {
  return { rpc: async () => result } as never;
}

describe("restoreAccountIfPending", () => {
  it("returns true when cancel_account_deletion actually restored the account", async () => {
    expect(await restoreAccountIfPending(fakeSupabase({ data: true, error: null }))).toBe(true);
  });

  it("returns false when nothing was pending", async () => {
    expect(await restoreAccountIfPending(fakeSupabase({ data: false, error: null }))).toBe(false);
  });

  it("returns false (never throws) when the call errors, so a flaky RPC never blocks sign-in", async () => {
    expect(await restoreAccountIfPending(fakeSupabase({ data: null, error: new Error("boom") }))).toBe(false);
  });
});
