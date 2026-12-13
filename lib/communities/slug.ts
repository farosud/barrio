// Ticket 017: community slug rules, mirrored in SQL
// (supabase/migrations/20261213120003_ticket017_slug_rules.sql) - keep
// both lists in sync.
//
// 3 to 30 characters, lowercase a-z/0-9 and single hyphens, no leading,
// trailing or double hyphen.
const SLUG_FORMAT = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MIN_SLUG_LENGTH = 3;
const MAX_SLUG_LENGTH = 30;

// Route segments this app already uses at the top level, plus a few
// obviously-reserved words - mirrors is_reserved_slug() exactly.
export const RESERVED_SLUGS = [
  "nueva",
  "crear",
  "api",
  "admin",
  "c",
  "invite",
  "profile",
  "auth",
  "mcp",
  "calendar",
  "onboarding",
  "welcome",
  "sign-in",
  "sign-up",
  "verify",
  "unsubscribe",
  "comunidades",
] as const;

export function isValidSlugFormat(slug: string): boolean {
  return slug.length >= MIN_SLUG_LENGTH && slug.length <= MAX_SLUG_LENGTH && SLUG_FORMAT.test(slug);
}

export function isReservedSlug(slug: string): boolean {
  return (RESERVED_SLUGS as readonly string[]).includes(slug);
}

/** Format valid and not reserved - does not check availability (that's community_slug_available(), async). */
export function isValidSlug(slug: string): boolean {
  return isValidSlugFormat(slug) && !isReservedSlug(slug);
}

/**
 * Auto-suggests a slug from a community name: strips accents, lowercases,
 * collapses anything that isn't a-z/0-9 into a single hyphen, and trims
 * leading/trailing hyphens. The result may still be too short (e.g. a
 * one-letter name) or collide with an existing slug - the wizard's live
 * check (community_slug_available) is what actually decides that, this is
 * only a starting point the member can edit.
 */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");
}
