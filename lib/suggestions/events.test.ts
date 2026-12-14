import { describe, expect, it } from "vitest";
import { parseEventBatch } from "./events";

const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000b2";

describe("parseEventBatch", () => {
  it("accepts seen, dismiss with a reason, and iría toggles", () => {
    expect(parseEventBatch({ events: [{ id: A, kind: "seen" }, { id: B, kind: "dismiss", reason: "venue" }, { id: A, kind: "iria_on" }] })).toEqual([
      { id: A, kind: "seen", reason: null },
      { id: B, kind: "dismiss", reason: "venue" },
      { id: A, kind: "iria_on", reason: null },
    ]);
  });

  it("collapses repeated seen events", () => {
    expect(parseEventBatch({ events: [{ id: A, kind: "seen" }, { id: A, kind: "seen" }] })).toHaveLength(1);
  });

  it("rejects bad ids, kinds the client can't send, reasons off dismiss, and empty or huge batches", () => {
    expect(parseEventBatch({ events: [{ id: "x", kind: "seen" }] })).toBeNull();
    expect(parseEventBatch({ events: [{ id: A, kind: "remix_published" }] })).toBeNull();
    expect(parseEventBatch({ events: [{ id: A, kind: "seen", reason: "venue" }] })).toBeNull();
    expect(parseEventBatch({ events: [] })).toBeNull();
    expect(parseEventBatch({ events: Array.from({ length: 51 }, () => ({ id: A, kind: "iria_on" })) })).toBeNull();
    expect(parseEventBatch(null)).toBeNull();
  });
});
