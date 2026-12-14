// Ticket 004: "¿dónde te encontramos?" - normalising a LinkedIn, X or
// GitHub handle, @handle or full profile URL (including a country
// subdomain and a query string) into the bare handle we store. Ported from
// Emi's clickable demo's normSocial() (barrio-demo-src/app.tsx) so the
// real app accepts and rejects exactly what the demo does.

export type SocialNetwork = "linkedin" | "x" | "github";

export type NormalizeHandleResult = {
  /** The normalised handle, or "" when the input was empty or invalid. */
  value: string;
  /** A short es-AR message to show next to the field, or null when valid. */
  error: string | null;
};

export const SOCIAL_NETWORKS: readonly {
  id: SocialNetwork;
  label: string;
  mark: string;
  placeholder: string;
}[] = [
  { id: "linkedin", label: "LinkedIn", mark: "in", placeholder: "tu usuario o linkedin.com/in/..." },
  { id: "x", label: "X (Twitter)", mark: "X", placeholder: "@tu_usuario o x.com/..." },
  { id: "github", label: "GitHub", mark: "GH", placeholder: "tu usuario o github.com/..." },
];

const NETWORK_HOSTS: Record<SocialNetwork, readonly string[]> = {
  linkedin: ["linkedin.com"],
  x: ["x.com", "twitter.com"],
  github: ["github.com"],
};

const NETWORK_LABEL: Record<SocialNetwork, string> = { linkedin: "LinkedIn", x: "X", github: "GitHub" };

const GENERIC_ERROR = "revisá el usuario: usá tu @ o el link del perfil";

/**
 * Accepts a bare handle, an @handle, or a full profile URL for the given
 * network (with or without `https://`, `www.`, a two-letter country
 * subdomain, a trailing slash or a query string) and returns the bare
 * handle we store. A URL from a different network, or a handle with
 * spaces/invalid characters (including an X handle over 15 characters),
 * is rejected with a short message instead.
 */
export function normalizeSocialHandle(network: SocialNetwork, raw: string): NormalizeHandleResult {
  let value = raw.trim();
  if (!value) return { value: "", error: null };

  const looksLikeUrl =
    /^(https?:\/\/)?(www\.|[a-z]{2}\.)?(linkedin\.com|x\.com|twitter\.com|github\.com)\//i.test(value) ||
    /^https?:\/\//i.test(value) ||
    /\.(com|net|org)\//i.test(value);

  if (looksLikeUrl) {
    const hostMatch = value.match(/^(?:https?:\/\/)?(?:www\.|[a-z]{2}\.)?([^/]+)\//i);
    const host = hostMatch?.[1]?.toLowerCase() ?? "";
    if (!NETWORK_HOSTS[network].includes(host)) {
      return { value: "", error: `ese link no parece de ${NETWORK_LABEL[network]}` };
    }
    value = value.replace(/^(?:https?:\/\/)?(?:www\.|[a-z]{2}\.)?[^/]+\//i, "");
    if (network === "linkedin") value = value.replace(/^(in|pub)\//i, "");
  }

  if (/\s/.test(value)) return { value: "", error: GENERIC_ERROR };

  value = value.split(/[/?#]/)[0].replace(/^@/, "");

  const isValid =
    network === "linkedin"
      ? /^[a-z0-9\-_%]{3,100}$/i.test(value)
      : network === "x"
        ? /^[a-z0-9_]{1,15}$/i.test(value)
        : /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(value);

  if (!isValid) {
    if (network === "x" && /^[a-z0-9_]+$/i.test(value) && value.length > 15) {
      return { value: "", error: "los usuarios de X tienen hasta 15 caracteres. revisá que sea el tuyo." };
    }
    return { value: "", error: GENERIC_ERROR };
  }

  return { value, error: null };
}

/** "lo guardamos como ..." - how a saved handle reads back to the member. */
export function formatSavedHandle(network: SocialNetwork, value: string): string {
  return network === "linkedin" ? value : `@${value}`;
}
