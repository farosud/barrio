// P0 gap (3.5 action matrix, "export data: Admin: Full community export";
// 3.17 "exports as CSV"). A small pure helper so the escaping rules are
// unit tested once instead of inlined in the export route.
//
// Two separate guards, both always applied (never "guess intent"):
//   1. RFC 4180 quoting - any cell with a comma, quote or newline is
//      wrapped in double quotes, with internal quotes doubled.
//   2. Formula-injection guard (OWASP CSV injection) - a cell whose text
//      starts with =, +, - or @ gets a leading apostrophe first, so a
//      spreadsheet app treats it as text instead of evaluating a formula.
//      Applied even to a value that is legitimately a negative number or
//      plain text that happens to start with one of these characters -
//      the policy is "always guard", not "guess intent".

export type CsvCell = string | number | boolean | null | undefined;

const FORMULA_LEAD_CHARS = ["=", "+", "-", "@"];

function cellText(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

function guardFormulaInjection(text: string): string {
  return FORMULA_LEAD_CHARS.includes(text.charAt(0)) ? "'" + text : text;
}

function quoteIfNeeded(text: string): string {
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

/** One escaped CSV field: formula guard first, then RFC 4180 quoting. */
export function csvCell(value: CsvCell): string {
  return quoteIfNeeded(guardFormulaInjection(cellText(value)));
}

/** A full CSV document (CRLF rows, trailing CRLF) from a header row and data rows. */
export function toCsv(headers: string[], rows: CsvCell[][]): string {
  const lines = [headers, ...rows].map((row) => row.map(csvCell).join(","));
  return lines.join("\r\n") + "\r\n";
}
