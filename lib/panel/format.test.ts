import { describe, expect, it } from "vitest";
import { historyReason, historySentence } from "./format";
import type { HistoryEntry } from "./service";

function entry(overrides: Partial<HistoryEntry>): HistoryEntry {
  return { entryId: "1", kind: "role_change", actorName: "Ana", targetName: "Luis", reason: null, details: null, createdAt: "2026-12-14T12:00:00Z", ...overrides };
}

describe("historySentence", () => {
  it("names the actor and the person in a role change", () => {
    const line = historySentence(entry({ details: { from: "member", to: "organizer" } }));
    expect(line).toBe("Ana cambió el rol de Luis: miembro → organizador");
  });

  it("never prints a blank name", () => {
    const line = historySentence(entry({ actorName: null, targetName: null, details: { from: "member", to: "trusted_host" } }));
    expect(line).toBe("alguien cambió el rol de alguien sin nombre todavía: miembro → host de confianza");
  });

  it("reads an automatic promotion without an actor", () => {
    expect(historySentence(entry({ actorName: "automático", details: { from: "member", to: "trusted_host", automatic: true } }))).toBe(
      "automático: Luis pasó de miembro a host de confianza",
    );
  });

  it("tells the moderation actions apart", () => {
    expect(historySentence(entry({ kind: "member_suspend" }))).toBe("Ana suspendió a Luis");
    expect(historySentence(entry({ kind: "member_unsuspend" }))).toBe("Ana levantó la suspensión de Luis");
    expect(historySentence(entry({ kind: "member_remove" }))).toBe("Ana sacó a Luis de la comunidad");
    expect(historySentence(entry({ kind: "member_reinstate" }))).toBe("Ana volvió a habilitar a Luis");
    expect(historySentence(entry({ kind: "report_status", details: { to: "resuelto" } }))).toBe("Ana resolvió un reporte sobre Luis");
  });
});

describe("historyReason", () => {
  it("hides the default reasons the buttons send", () => {
    expect(historyReason(entry({ reason: "suspensión levantada" }))).toBeNull();
    expect(historyReason(entry({ reason: "vuelta habilitada" }))).toBeNull();
    expect(historyReason(entry({ reason: "faltó el respeto" }))).toBe("faltó el respeto");
  });
});
