import type { SocialProfileResult, SocialProfileSource } from "./source";

/**
 * The default. Fetches nothing and never calls out. Real fetching stays off
 * until Emi approves a provider and its price, and a provider is written
 * behind SocialProfileSource.
 */
export const disabledSocialSource: SocialProfileSource = {
  id: "disabled",
  supports: () => false,
  async fetchProfile(): Promise<SocialProfileResult> {
    return { status: "unavailable", reason: "disabled" };
  },
};
