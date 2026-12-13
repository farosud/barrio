import { describe, expect, it, vi } from "vitest";
import { resyncImportedEvents, toInstant } from "./resync-job";
import type { FetchLike } from "./link-import";

const NOW = new Date("2026-12-14T12:00:00Z");

function page(startDate: string, endDate?: string): string {
  const event = { "@type": "Event", name: "Asado de prueba", startDate, ...(endDate ? { endDate } : {}) };
  return '<script type="application/ld+json">' + JSON.stringify(event) + "</script>";
}

function fakeSupabase(rows: unknown[], rpcResult: boolean | null = true) {
  const updates: unknown[] = [];
  const rpc = vi.fn(async () => ({ data: rpcResult, error: null }));
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "not", "eq", "gt", "or", "order"]) chain[method] = () => chain;
  chain.limit = async () => ({ data: rows, error: null });
  chain.update = (values: unknown) => {
    updates.push(values);
    return { eq: async () => ({ error: null }) };
  };
  const supabase = { from: () => chain, rpc } as never;
  return { supabase, rpc, updates };
}

const row = { event_id: "ev-1", events: { source_url: "https://lu.ma/example-test", status: "published", start_at: "2026-12-20T20:00:00Z" } };
const ok = (html: string): FetchLike => async () => ({ ok: true, text: async () => html });

describe("toInstant", () => {
  it("accepts an offset or Z, refuses a time with no zone", () => {
    expect(toInstant("2026-12-20T20:00:00-03:00")).toBe("2026-12-20T23:00:00.000Z");
    expect(toInstant("2026-12-20T23:00:00Z")).toBe("2026-12-20T23:00:00.000Z");
    expect(toInstant("2026-12-20T20:00:00")).toBeNull();
    expect(toInstant(null)).toBeNull();
    expect(toInstant("garbage")).toBeNull();
  });
});

describe("resyncImportedEvents", () => {
  it("hands the page's times to resync_imported_event and counts a change", async () => {
    const { supabase, rpc } = fakeSupabase([row], true);
    const summary = await resyncImportedEvents(supabase, NOW, ok(page("2026-12-20T21:00:00-03:00", "2026-12-20T23:00:00-03:00")));
    expect(summary).toEqual({ checked: 1, changed: 1, unchanged: 0, failed: 0 });
    expect(rpc).toHaveBeenCalledWith("resync_imported_event", expect.objectContaining({ p_event_id: "ev-1", p_start_at: "2026-12-21T00:00:00.000Z", p_end_at: "2026-12-21T02:00:00.000Z" }));
  });

  it("counts a page that hasn't moved as unchanged", async () => {
    const { supabase } = fakeSupabase([row], false);
    expect(await resyncImportedEvents(supabase, NOW, ok(page("2026-12-20T21:00:00-03:00")))).toMatchObject({ unchanged: 1, changed: 0 });
  });

  it("records the reason and changes nothing when the page can't be read", async () => {
    const { supabase, rpc, updates } = fakeSupabase([row]);
    const summary = await resyncImportedEvents(supabase, NOW, async () => ({ ok: false, status: 500, text: async () => "" }));
    expect(summary.failed).toBe(1);
    expect(rpc).not.toHaveBeenCalled();
    expect(updates).toEqual([expect.objectContaining({ sync_error: expect.any(String), synced_at: NOW.toISOString() })]);
  });

  it("never guesses a time zone: a start with no offset is a failure, not a shifted plan", async () => {
    const { supabase, rpc } = fakeSupabase([row]);
    const summary = await resyncImportedEvents(supabase, NOW, ok(page("2026-12-20T21:00:00")));
    expect(summary.failed).toBe(1);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("does nothing when no imported plan is due", async () => {
    const { supabase, rpc } = fakeSupabase([]);
    expect(await resyncImportedEvents(supabase, NOW, ok(""))).toEqual({ checked: 0, changed: 0, unchanged: 0, failed: 0 });
    expect(rpc).not.toHaveBeenCalled();
  });
});
