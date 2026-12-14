import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "./csv";

describe("csvCell", () => {
  it("leaves a plain value untouched", () => {
    expect(csvCell("ana")).toBe("ana");
    expect(csvCell(5)).toBe("5");
    expect(csvCell(true)).toBe("true");
  });

  it("turns null/undefined into an empty field", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });

  it("quotes a value with a comma", () => {
    expect(csvCell("mendoza, argentina")).toBe('"mendoza, argentina"');
  });

  it("quotes and doubles internal quotes", () => {
    expect(csvCell('dijo "hola"')).toBe('"dijo ""hola"""');
  });

  it("quotes a value with a newline (either style)", () => {
    expect(csvCell("línea 1\nlínea 2")).toBe('"línea 1\nlínea 2"');
    expect(csvCell("línea 1\r\nlínea 2")).toBe('"línea 1\r\nlínea 2"');
  });

  it("prefixes a leading apostrophe for every formula-injection character", () => {
    expect(csvCell("=SUM(A1:A9)")).toBe("'=SUM(A1:A9)");
    expect(csvCell("+1 555 0100")).toBe("'+1 555 0100");
    expect(csvCell("-2")).toBe("'-2");
    expect(csvCell("@mention")).toBe("'@mention");
  });

  it("guards a legitimate negative number the same as any other leading-dash text", () => {
    // Policy is "always guard these", not "guess intent" - a real negative
    // number is still prefixed and, since it has no comma/quote/newline,
    // stays unquoted otherwise.
    expect(csvCell(-2)).toBe("'-2");
    expect(csvCell("-42.5")).toBe("'-42.5");
  });

  it("combines both guards when a formula-looking cell also needs quoting", () => {
    expect(csvCell("=A1,B1")).toBe("\"'=A1,B1\"");
  });

  it("does not guard a character that merely appears mid-string", () => {
    expect(csvCell("5-2=3")).toBe("5-2=3");
    expect(csvCell("precio: $10")).toBe("precio: $10");
  });
});

describe("toCsv", () => {
  it("joins header and rows with CRLF and a trailing CRLF", () => {
    const csv = toCsv(["nombre", "email"], [["ana", "ana@example.test"]]);
    expect(csv).toBe("nombre,email\r\nana,ana@example.test\r\n");
  });

  it("escapes every row independently", () => {
    const csv = toCsv(
      ["a", "b"],
      [
        ["uno", "=2+2"],
        ["dos, tres", 'con "comillas"'],
      ],
    );
    expect(csv).toBe('a,b\r\nuno,\'=2+2\r\n"dos, tres","con ""comillas"""\r\n');
  });

  it("returns just the header row (plus trailing CRLF) when there are no rows", () => {
    expect(toCsv(["solo", "header"], [])).toBe("solo,header\r\n");
  });
});
