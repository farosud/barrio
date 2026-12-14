/**
 * The errors object with one field's message removed - what a form does the
 * moment the person edits that field, so a stale "contanos el lugar" does not
 * stay under a field they just filled in. Returns the same object when there is
 * nothing to remove, so React skips the re-render.
 */
export function withoutFieldError<T extends Partial<Record<string, string>>>(errors: T, field: keyof T): T {
  if (!(field in errors)) return errors;
  const rest = { ...errors };
  delete rest[field];
  return rest;
}
