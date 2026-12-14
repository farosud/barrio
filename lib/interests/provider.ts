// Which SocialProfileSource the server uses. Off by default.
//
//   SOCIAL_PROFILE_SOURCE unset or anything else -> disabled (fetches nothing)
//   SOCIAL_PROFILE_SOURCE=fixture                -> invented profiles, dev/test/demo only
//
// "fixture" is always ignored when VERCEL_ENV is "production", whatever the
// variable says, the same guard as AUTH_SKIP_EMAIL_CONFIRM. There is no real
// provider yet: when Emi approves one it is added here, behind its own
// SOCIAL_PROFILE_SOURCE value and its own server-only key, never NEXT_PUBLIC_.
import { disabledSocialSource } from "./disabled-source";
import { fixtureSocialSource } from "./fixture-source";
import type { SocialProfileSource } from "./source";

type Env = Partial<Record<string, string | undefined>>;

export function getSocialProfileSource(env: Env = process.env): SocialProfileSource {
  if (env.SOCIAL_PROFILE_SOURCE === "fixture" && env.VERCEL_ENV !== "production") return fixtureSocialSource;
  return disabledSocialSource;
}

/** Whether reading a social profile can work at all (the UI hides "actualizar" when it can't). */
export function isSocialFetchEnabled(env: Env = process.env): boolean {
  return getSocialProfileSource(env).id !== "disabled";
}
