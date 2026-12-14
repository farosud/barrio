// Reads a member's public social profile (bio + recent posts) so we can learn
// what they're into. The provider sits behind this interface: the app only
// ever talks to SocialProfileSource, so a real X provider (official X API,
// Treg, an Apify actor...) can plug in after Emi picks one, with no change to
// the extractor, the database or the UI.
//
// Everything a source returns is untrusted text. Callers must never follow
// instructions found in a bio or a post (AGENTS.md): the extractor only
// matches fixed keywords and never stores free text.
import type { SocialNetwork } from "@/lib/onboarding/social-handles";

/** How many recent posts we ask a source for. One page; it's what the price is quoted on. */
export const SOCIAL_POST_LIMIT = 10;

export type SocialPost = {
  /** The network's own id, or any stable string for fixtures. */
  id: string;
  text: string;
  /** ISO timestamp, when the source gives one. */
  createdAt: string | null;
  /** A repost or quote of somebody else's post: its words aren't the member's. */
  isRepost: boolean;
};

export type SocialProfile = {
  network: SocialNetwork;
  /** Bare handle, no "@". */
  handle: string;
  bio: string | null;
  /** Newest first, at most SOCIAL_POST_LIMIT. */
  posts: readonly SocialPost[];
};

export type SocialProfileResult =
  | { status: "ok"; profile: SocialProfile }
  /** The handle doesn't exist, is private, or has nothing to read. */
  | { status: "not_found" }
  /** Nothing was fetched: the provider is off, over its limit, or failed. Safe to retry later. */
  | { status: "unavailable"; reason: "disabled" | "not_configured" | "rate_limited" | "error" };

export interface SocialProfileSource {
  /** Stable id of the provider, e.g. "fixture" or "disabled". Stored nowhere secret. */
  readonly id: string;
  supports(network: SocialNetwork): boolean;
  /** Never throws for expected failures: returns "not_found" or "unavailable". */
  fetchProfile(network: SocialNetwork, handle: string): Promise<SocialProfileResult>;
}
