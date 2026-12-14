import { describe, expect, it, vi } from "vitest";
import { hardDeleteDueAccounts } from "./hard-delete-job";

const NOW = new Date("2026-12-28T12:00:00Z");

function fakeSupabase(dueIds: string[], deleteUserResult: (id: string) => { error: Error | null } = () => ({ error: null })) {
  const rpc = vi.fn(async () => ({ data: dueIds, error: null }));
  const deleteUser = vi.fn(async (id: string) => deleteUserResult(id));
  const supabase = { rpc, auth: { admin: { deleteUser } } } as never;
  return { supabase, rpc, deleteUser };
}

describe("hardDeleteDueAccounts", () => {
  it("asks the SQL job for the due accounts and deletes each one through the admin API", async () => {
    const { supabase, rpc, deleteUser } = fakeSupabase(["user-1", "user-2"]);
    const summary = await hardDeleteDueAccounts(supabase, NOW);

    expect(rpc).toHaveBeenCalledWith("hard_delete_due_accounts", { p_now: NOW.toISOString() });
    expect(deleteUser).toHaveBeenCalledTimes(2);
    expect(deleteUser).toHaveBeenNthCalledWith(1, "user-1");
    expect(deleteUser).toHaveBeenNthCalledWith(2, "user-2");
    expect(summary).toEqual({ due: 2, deleted: 2, failed: 0 });
  });

  it("is a no-op when nothing is due", async () => {
    const { supabase, deleteUser } = fakeSupabase([]);
    expect(await hardDeleteDueAccounts(supabase, NOW)).toEqual({ due: 0, deleted: 0, failed: 0 });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("counts a failed admin delete without throwing, so the rest of the batch still runs", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { supabase, deleteUser } = fakeSupabase(["user-1", "user-2"], (id) =>
      id === "user-1" ? { error: new Error("boom") } : { error: null },
    );
    const summary = await hardDeleteDueAccounts(supabase, NOW);

    expect(deleteUser).toHaveBeenCalledTimes(2);
    expect(summary).toEqual({ due: 2, deleted: 1, failed: 1 });
  });

  it("throws when the SQL job itself fails, never silently skipping", async () => {
    const supabase = { rpc: vi.fn(async () => ({ data: null, error: new Error("db down") })) } as never;
    await expect(hardDeleteDueAccounts(supabase, NOW)).rejects.toThrow("db down");
  });

  it("defaults `now` to the current time when not given", async () => {
    const { supabase, rpc } = fakeSupabase([]);
    await hardDeleteDueAccounts(supabase);
    expect(rpc).toHaveBeenCalledWith("hard_delete_due_accounts", { p_now: expect.any(String) });
  });
});
