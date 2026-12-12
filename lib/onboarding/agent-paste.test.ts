import { describe, expect, it } from "vitest";
import { AGENT_PROMPT, ARCHETYPES, MAX_AGENT_PASTE_LENGTH, parseAgentPaste, stripPersonalData } from "./agent-paste";

const SAMPLE_PASTE = `{
  "arquetipo": "Constructor",
  "arquetipo_secundario": "Conector",
  "intro_extro": 3,
  "tamano_grupo": "chico",
  "conoce_gente": "en cenas chicas, hablando de proyectos",
  "energia": "noches entre semana",
  "formatos": ["cenas", "talleres", "charlas", "podcasts o spaces"],
  "temas": ["emprender", "producto"],
  "construyendo_o_aprendiendo": "una app propia",
  "quiere_conocer": "founders y gente que hace cosas",
  "no_rotundos": ["fiestas muy grandes"],
  "espontaneo_planificado": "mixto",
  "frecuencia": "una vez por semana",
  "online": { "llamadas_grupales": true, "podcasts_o_spaces": true, "escuchar_o_hablar": "ambos", "modalidad": "híbrido" }
}
Es curiosa y le gusta conectar en grupos chicos. Mandale un mail a sofi@example.com o llamala al 261 555-1234 si hace falta algo.`;

describe("AGENT_PROMPT", () => {
  it("forbids sharing every category of private info", () => {
    const privacySection = AGENT_PROMPT.split("\n\n")[1];
    for (const term of ["dirección", "teléfono", "email", "ubicación exacta", "trabajo o empleador", "salud", "finanzas", "familiares o parejas"]) {
      expect(privacySection).toContain(term);
    }
  });

  it("lists every archetype with its one-line description", () => {
    for (const archetype of ARCHETYPES) {
      expect(AGENT_PROMPT).toContain(`${archetype.label}: ${archetype.desc}`);
    }
  });
});

describe("parseAgentPaste", () => {
  it("parses the fixed-format JSON into a preview", () => {
    const result = parseAgentPaste(SAMPLE_PASTE);
    expect(result.preview).toEqual({
      archetype: "constructor",
      secondaryArchetype: "conector",
      groupSize: "chico",
      formats: ["cenas", "talleres", "charlas", "podcasts o spaces"],
      modality: "híbrido",
    });
  });

  it("strips the email and phone from the trailing summary before saving", () => {
    const result = parseAgentPaste(SAMPLE_PASTE);
    expect(result.summary).not.toContain("sofi@example.com");
    expect(result.summary).not.toContain("261 555-1234");
    expect(result.summary).toContain("curiosa y le gusta conectar en grupos chicos");
    expect(result.removedCount).toBeGreaterThanOrEqual(2);
  });

  it("accepts handles and @handles case-insensitively for the archetype names", () => {
    const result = parseAgentPaste('{"arquetipo": "EXPLORADOR", "arquetipo_secundario": "tranqui"}');
    expect(result.preview).toMatchObject({ archetype: "explorador", secondaryArchetype: "tranqui" });
  });

  it("returns no preview, only a stripped summary, for free text with no fixed format", () => {
    const result = parseAgentPaste("me gusta correr y cocinar, mi mail es ana@example.com");
    expect(result.preview).toBeNull();
    expect(result.summary).not.toContain("ana@example.com");
    expect(result.summary).toContain("me gusta correr y cocinar");
  });

  it("returns no preview for an empty paste", () => {
    const result = parseAgentPaste("");
    expect(result.preview).toBeNull();
    expect(result.summary).toBe("");
    expect(result.removedCount).toBe(0);
  });

  it("truncates at MAX_AGENT_PASTE_LENGTH", () => {
    const huge = "a".repeat(MAX_AGENT_PASTE_LENGTH + 500);
    const result = parseAgentPaste(huge);
    expect(result.summary.length).toBeLessThanOrEqual(MAX_AGENT_PASTE_LENGTH);
  });

  it("ignores fields outside the fixed format instead of storing them", () => {
    const result = parseAgentPaste('{"arquetipo": "Tranqui", "direccion_secreta": "Mitre 742"}');
    expect(result.preview).toEqual({
      archetype: "tranqui",
      secondaryArchetype: null,
      groupSize: null,
      formats: [],
      modality: null,
    });
  });
});

describe("stripPersonalData - private info in pastes", () => {
  it("removes an email address", () => {
    const result = stripPersonalData("mi mail es juan.perez@example.com, avisame");
    expect(result.value).not.toContain("@example.com");
    expect(result.removedCount).toBe(1);
  });

  it("removes a phone number", () => {
    const result = stripPersonalData("llamame al 261 555-1234 cuando quieras");
    expect(result.value).not.toContain("555-1234");
    expect(result.removedCount).toBe(1);
  });

  it("removes a URL", () => {
    const result = stripPersonalData("mirá esto https://instagram.com/fulano que buena onda");
    expect(result.value).not.toContain("instagram.com");
    expect(result.removedCount).toBe(1);
  });

  it("removes a CUIT", () => {
    const result = stripPersonalData("mi cuit es 20-12345678-3 por si hace falta");
    expect(result.value).not.toContain("12345678");
    expect(result.removedCount).toBe(1);
  });

  it("removes a dotted DNI number", () => {
    const result = stripPersonalData("mi dni es 30.123.456 justo lo tengo a mano");
    expect(result.value).not.toContain("30.123.456");
    expect(result.removedCount).toBe(1);
  });

  it("removes a street address", () => {
    const result = stripPersonalData("vivo en Avenida San Martín 742, cerca del centro");
    expect(result.value).not.toContain("742");
    expect(result.value).not.toMatch(/Avenida San Martín/);
    expect(result.removedCount).toBe(1);
  });

  it("removes every category from one combined paste", () => {
    const paste =
      "Soy curiosa y vivo cerca. Mi mail es ana@example.com y mi cel 261 555-1234. " +
      "Mirá mi insta https://instagram.com/ana. Vivo en Avenida San Martín 742.";
    const result = stripPersonalData(paste);
    expect(result.value).not.toContain("ana@example.com");
    expect(result.value).not.toContain("555-1234");
    expect(result.value).not.toContain("instagram.com");
    expect(result.value).not.toContain("742");
    expect(result.value).toContain("Soy curiosa y vivo cerca");
    expect(result.removedCount).toBeGreaterThanOrEqual(4);
  });

  it("leaves ordinary text untouched", () => {
    const result = stripPersonalData("me gusta correr los domingos y cocinar los findes");
    expect(result.value).toBe("me gusta correr los domingos y cocinar los findes");
    expect(result.removedCount).toBe(0);
  });
});
