import { describe, expect, it } from "vitest";
import { EXPORT_SOURCES, buildMyDataExport, exportFileName } from "./export";

function fakeSupabase() {
  const calls: { table: string; columns: string; column: string; value: string }[] = [];
  const client = {
    from(table: string) {
      return {
        select(columns: string) {
          return {
            eq(column: string, value: string) {
              calls.push({ table, columns, column, value });
              return Promise.resolve({ data: [{ table }], error: null });
            },
          };
        },
      };
    },
  };
  return { client: client as never, calls };
}

describe("buildMyDataExport", () => {
  it("reads every source filtered to the member's own id", async () => {
    const { client, calls } = fakeSupabase();
    const result = await buildMyDataExport(client, "me", new Date("2026-12-14T12:00:00Z"));
    expect(calls).toHaveLength(EXPORT_SOURCES.length);
    expect(calls.every((c) => c.value === "me")).toBe(true);
    expect(Object.keys(result.data)).toEqual(EXPORT_SOURCES.map(([table]) => table));
  });

  it("includes the interests read from their public X, and where from", async () => {
    const { client, calls } = fakeSupabase();
    const result = await buildMyDataExport(client, "me");
    expect(Object.keys(result.data)).toEqual(expect.arrayContaining(["member_interests", "member_interest_sources"]));
    expect(calls.find((c) => c.table === "member_interests")?.column).toBe("user_id");
  });

  it("never reads reliability data or token secrets", async () => {
    const { client, calls } = fakeSupabase();
    await buildMyDataExport(client, "me");
    expect(calls.some((c) => /no_show|reliab|calendar_feed/.test(c.table))).toBe(false);
    const tokens = calls.find((c) => c.table === "agent_tokens");
    expect(tokens?.columns).not.toMatch(/hash|\*/);
  });
});

describe("exportFileName", () => {
  it("names the file by date", () => {
    expect(exportFileName(new Date("2026-12-14T12:00:00Z"))).toBe("barrio-mis-datos-2026-12-14.json");
  });
});
