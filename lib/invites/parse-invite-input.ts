// What a signed-in member with no community can paste to get in: the invite link
// someone sent them (https://.../invite/CODE), a community link
// (https://.../c/slug or .../c/slug/unirme) or the bare invite code.

export type InviteInput = { kind: "invite"; code: string } | { kind: "community"; slug: string };

const BARE_CODE = /^[A-Za-z0-9]{6,32}$/;
const GENERATED_CODE = /^[0-9a-f]{10}$/i;
const SLUG = /^[a-z0-9][a-z0-9-]{0,60}$/;

function normalizeCode(code: string): string {
  // generate_invite_code() makes 10 upper-case hex characters; a code typed from memory may be lower-case.
  return GENERATED_CODE.test(code) ? code.toUpperCase() : code;
}

/** Where the pasted text points, or null when it is neither a known link shape nor a plausible code. */
export function parseInviteInput(raw: string): InviteInput | null {
  const text = raw.trim();
  if (!text) return null;

  if (BARE_CODE.test(text)) return { kind: "invite", code: normalizeCode(text) };

  let path: string;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    path = url.pathname;
  } catch {
    return null;
  }

  const segments = path.split("/").filter(Boolean).map((segment) => decodeURIComponent(segment));
  if (segments[0] === "invite" && segments[1] && BARE_CODE.test(segments[1])) {
    return { kind: "invite", code: normalizeCode(segments[1]) };
  }
  if (segments[0] === "c" && segments[1] && SLUG.test(segments[1])) {
    return { kind: "community", slug: segments[1] };
  }
  return null;
}
