/** The URL if it is http(s), otherwise null: a plan's link is typed by a member, so never render anything else as a link. */
export function httpUrlOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** "lu.ma/abc123" - the host and path of a link, without the scheme or "www.". */
export function linkLabel(value: string | null | undefined): string {
  const href = httpUrlOrNull(value);
  if (!href) return "";
  const url = new URL(href);
  const path = url.pathname === "/" ? "" : url.pathname;
  return url.hostname.replace(/^www\./, "") + path;
}
