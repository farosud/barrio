import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { openDueWaves } from "./job";

function client(result: { data: unknown; error: { message: string } | null }) {
  const rpc = vi.fn().mockResolvedValue(result);
  return { supabase: { rpc } as unknown as SupabaseClient, rpc };
}

describe("openDueWaves", () => {
  it("calls open_due_waves with the given clock and returns how many waves opened", async () => {
    const { supabase, rpc } = client({ data: 2, error: null });
    const now = new Date("2026-12-14T12:00:00.000Z");
    await expect(openDueWaves(supabase, now)).resolves.toBe(2);
    expect(rpc).toHaveBeenCalledWith("open_due_waves", { p_now: "2026-12-14T12:00:00.000Z" });
  });

  it("returns 0 when the database returns null", async () => {
    const { supabase } = client({ data: null, error: null });
    await expect(openDueWaves(supabase)).resolves.toBe(0);
  });

  it("throws the database error", async () => {
    const { supabase } = client({ data: null, error: { message: "boom" } });
    await expect(openDueWaves(supabase)).rejects.toThrow("boom");
  });
});
