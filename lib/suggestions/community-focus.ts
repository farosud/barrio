// Community focus: what a community is about, read from the purpose text its
// admin writes in panel > ajustes ("de qué va la comunidad"). The text is
// untrusted, so nothing from it is ever shown or followed: it is only matched
// against this fixed list of themes, and only a theme id can come out.
// Rule-based, no model and no network. Politics, religion, health and similar
// are left out on purpose.

export const FOCUS_THEMES = [
  "ia",
  "cripto",
  "emprender",
  "tecnologia",
  "inversion",
  "deporte",
  "aire_libre",
  "gastronomia",
  "cultura",
  "juegos",
  "social",
] as const;

export type FocusTheme = (typeof FOCUS_THEMES)[number];

/** Shown in the settings screen and in a card's reason line. */
export const FOCUS_THEME_LABELS: Record<FocusTheme, string> = {
  ia: "ia",
  cripto: "cripto",
  emprender: "emprender",
  tecnologia: "tecnología",
  inversion: "inversión",
  deporte: "deporte",
  aire_libre: "aire libre",
  gastronomia: "comida y vino",
  cultura: "cultura",
  juegos: "juegos",
  social: "conocer gente",
};

/**
 * Lower-case, accent-free keywords in Spanish and English. A trailing "*"
 * matches any word that starts with the stem; a keyword with a space is a
 * phrase of whole words. Everything else is a whole word, so "ia" never
 * matches inside "gracias".
 */
const KEYWORDS: Record<FocusTheme, readonly string[]> = {
  ia: ["ia", "ai", "inteligencia artificial", "artificial intelligence", "machine learning", "llm", "llms", "agentes", "agents", "genai"],
  cripto: ["cripto*", "crypto*", "blockchain", "web3", "bitcoin", "ethereum", "solana", "defi", "onchain", "stablecoin*", "token*", "dao", "daos"],
  emprender: ["emprend*", "startup*", "founder*", "fundador*", "entrepreneur*", "negocio*", "proyectos", "pyme*"],
  tecnologia: ["tecnolog*", "tech", "software", "program*", "developer*", "desarrollador*", "dev", "devs", "builder*", "hack*", "codigo", "ingenier*"],
  inversion: ["inversi*", "inversor*", "invest*", "venture", "vc", "vcs", "finanzas", "financ*", "fundrais*"],
  deporte: ["deport*", "correr", "running", "runner*", "trail", "entren*", "bici*", "cicl*", "fitness", "futbol", "padel", "nata*"],
  aire_libre: ["aire libre", "montana*", "trekking", "senderismo", "caminata*", "escal*", "outdoor*", "naturaleza", "camping"],
  gastronomia: ["gastronom*", "cocin*", "comida*", "cenas", "vino*", "bodega*", "cata", "catas", "food*", "wine"],
  cultura: ["cultur*", "libro*", "lectura", "leer", "arte", "cine", "musica", "fotograf*", "escrib*", "teatro", "books"],
  juegos: ["juegos", "gaming", "gamer*", "ajedrez", "board games"],
  social: ["conocer gente", "gente nueva", "amistad*", "amigos", "amigas", "friends"],
};

export const PURPOSE_MAX_LENGTH = 600;

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function matches(keyword: string, words: readonly string[], padded: string): boolean {
  if (keyword.includes(" ")) return padded.includes(` ${keyword} `);
  if (keyword.endsWith("*")) {
    const stem = keyword.slice(0, -1);
    return words.some((word) => word.startsWith(stem));
  }
  return words.includes(keyword);
}

/**
 * The themes a community's purpose text names, in FOCUS_THEMES order.
 * Empty when there is no text or nothing in it is recognised; the deck then
 * stays general.
 */
export function detectFocus(purpose: string | null | undefined): FocusTheme[] {
  if (!purpose) return [];
  const clean = normalize(purpose.slice(0, PURPOSE_MAX_LENGTH * 2));
  if (!clean) return [];
  const words = clean.split(" ");
  const padded = ` ${clean} `;
  return FOCUS_THEMES.filter((theme) => KEYWORDS[theme].some((keyword) => matches(keyword, words, padded)));
}

/** "ia, cripto y emprender". */
export function focusLabelList(themes: readonly FocusTheme[]): string {
  const labels = themes.map((theme) => FOCUS_THEME_LABELS[theme]);
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} y ${labels.at(-1)}`;
}
