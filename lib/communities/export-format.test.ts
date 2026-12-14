import { describe, expect, it } from "vitest";
import { memberLabel } from "@/lib/profile/labels";
import { exportDateTime, exportName, exportRole, exportRsvpStatus } from "./export-format";

describe("community export formatting", () => {
  it("writes roles in Spanish", () => {
    expect(exportRole("member")).toBe("miembro");
    expect(exportRole("trusted_host")).toBe("host de confianza");
    expect(exportRole("organizer")).toBe("organizador");
    expect(exportRole("admin")).toBe("admin");
    expect(exportRole(null)).toBe("");
  });

  it("writes RSVP states in Spanish", () => {
    expect(exportRsvpStatus("going")).toBe("voy");
    expect(exportRsvpStatus("maybe")).toBe("quizás");
    expect(exportRsvpStatus("not_going")).toBe("no voy");
    expect(exportRsvpStatus("waitlist")).toBe("en lista de espera");
    expect(exportRsvpStatus("cancelled")).toBe("canceló");
  });

  it("writes times day first, 24 hours, in the Mendoza zone", () => {
    expect(exportDateTime("2026-12-13T14:19:43.606867+00:00")).toBe("13/12/2026 11:19");
    expect(exportDateTime("2026-12-14T02:30:00Z")).toBe("13/12/2026 23:30");
    expect(exportDateTime("2026-12-14T00:00:00Z", "UTC")).toBe("14/12/2026 00:00");
    expect(exportDateTime(null)).toBe("");
    expect(exportDateTime("no es fecha")).toBe("no es fecha");
  });

  it("never leaves a name blank", () => {
    expect(exportName("")).toBe(memberLabel(""));
    expect(exportName("   ")).not.toBe("");
    expect(exportName("Ana")).toBe("Ana");
  });
});
