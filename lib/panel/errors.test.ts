import { describe, expect, it } from "vitest";
import { panelErrorCode, panelErrorText, panelOkText, reinstatedOkCode } from "./errors";

describe("panel errors", () => {
  it("maps known database messages to fixed codes", () => {
    expect(panelErrorCode(new Error("resolver un reporte requiere una nota"))).toBe("report_note");
    expect(panelErrorCode(new Error("cannot change your own role"))).toBe("role_self");
    expect(panelErrorCode(new Error("cannot demote the last admin of a community"))).toBe("role_last_admin");
    expect(panelErrorCode(new Error("ya tiene ese rol"))).toBe("role_same");
    expect(panelErrorCode(new Error("connection reset"))).toBe("failed");
  });

  it("only ever renders a known sentence for a code", () => {
    expect(panelErrorText("report_note")).toBe("para resolver un reporte escribí una nota.");
    expect(panelErrorText("<script>")).toBe("no pudimos completar esa acción. probá de nuevo.");
    expect(panelErrorText(undefined)).toBeNull();
    expect(panelOkText("role")).toBe("listo, cambiamos el rol.");
    expect(panelOkText(reinstatedOkCode("public"))).toBe("listo, esa persona ya puede volver a sumarse: la comunidad es pública.");
    expect(panelOkText(reinstatedOkCode("request"))).toBe("listo, esa persona ya puede volver a pedir entrar.");
    expect(panelOkText(reinstatedOkCode("invite_only"))).toBe("listo, esa persona puede volver a entrar con una invitación.");
    expect(panelOkText("nope")).toBeNull();
  });
});
