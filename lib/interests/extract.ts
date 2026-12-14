// Rule-based interest extraction from a public bio and recent posts. Pure:
// no I/O, no model, same input -> same output. A free-tier LLM could replace
// it later behind InterestExtractor; the rules stay as the fallback.
//
// Safety: bio and posts are untrusted text. We only count keyword matches
// against the fixed taxonomy, so a post can never add an interest we didn't
// define, and nothing a post says is stored or followed.
import { INTEREST_TAXONOMY, type InterestEntry, type InterestKind } from "./taxonomy";

export type ExtractInput = {
  bio: string | null;
  posts: readonly { text: string; isRepost: boolean }[];
};

export type ExtractedInterest = {
  label: string;
  kind: InterestKind;
  /** 0 to 1 (two decimals): how strongly it shows up. */
  weight: number;
};

export interface InterestExtractor {
  readonly id: string;
  extract(input: ExtractInput): Promise<ExtractedInterest[]>;
}

export const EXTRACT_RULES = {
  /** A match in the bio counts this much: it's how the person describes themselves. */
  bioPoints: 2,
  /** Each post that mentions it counts once, however many times it repeats. */
  postPoints: 1,
  /** Below this it's noise (one passing mention in one post). */
  minScore: 2,
  /** Score that reads as a full-strength interest (weight 1). */
  fullScore: 5,
  maxInterests: 12,
  /** Longest text we scan per bio or post (a post is 280 chars, longer ones are cut). */
  maxTextLength: 1000,
} as const;

/** Lowercase, no accents, no links, no @mentions. Hashtags keep their word. */
export function normalizeText(text: string): string {
  return text
    .slice(0, EXTRACT_RULES.maxTextLength)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/(^|[^a-z0-9_])@[a-z0-9_]+/g, "$1 ")
    .replace(/#/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const NEEDS_BOUNDARY = "(?<![a-z0-9])";
const ENDS_BOUNDARY = "(?![a-z0-9])";

function keywordPattern(keyword: string): string {
  const stem = keyword.endsWith("*");
  const body = (stem ? keyword.slice(0, -1) : keyword).replace(/[^a-z0-9 ]/g, "").replace(/ +/g, " ");
  return body.split(" ").join(" ") + (stem ? "[a-z0-9]*" : "");
}

const MATCHERS: readonly { entry: InterestEntry; pattern: RegExp }[] = INTEREST_TAXONOMY.map((entry) => ({
  entry,
  pattern: new RegExp(NEEDS_BOUNDARY + "(?:" + entry.keywords.map(keywordPattern).join("|") + ")" + ENDS_BOUNDARY),
}));

export function extractInterests(input: ExtractInput): ExtractedInterest[] {
  const bio = input.bio ? normalizeText(input.bio) : "";
  // A repost isn't the member's own voice, so it doesn't count.
  const posts = input.posts.filter((post) => !post.isRepost).map((post) => normalizeText(post.text));

  const scored: (ExtractedInterest & { score: number })[] = [];
  for (const { entry, pattern } of MATCHERS) {
    let score = 0;
    if (bio && pattern.test(bio)) score += EXTRACT_RULES.bioPoints;
    for (const text of posts) if (text && pattern.test(text)) score += EXTRACT_RULES.postPoints;
    if (score < EXTRACT_RULES.minScore) continue;
    const weight = Math.round(Math.min(1, score / EXTRACT_RULES.fullScore) * 100) / 100;
    scored.push({ label: entry.label, kind: entry.kind, weight, score });
  }

  scored.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label, "es"));
  return scored.slice(0, EXTRACT_RULES.maxInterests).map(({ label, kind, weight }) => ({ label, kind, weight }));
}

/** The rule-based extractor as an InterestExtractor, for callers that take the interface. */
export const ruleInterestExtractor: InterestExtractor = {
  id: "rules",
  async extract(input) {
    return extractInterests(input);
  },
};
