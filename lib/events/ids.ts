const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Route params come from the URL bar: a malformed id must be a 404, not a database error. */
export function isUuid(value: string): boolean {
  return UUID.test(value);
}
