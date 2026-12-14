import { describe, expect, it } from "vitest";
import { disabledSocialSource } from "./disabled-source";
import { FIXTURE_HANDLES, fixtureSocialSource } from "./fixture-source";
import { getSocialProfileSource, isSocialFetchEnabled } from "./provider";
import { SOCIAL_POST_LIMIT } from "./source";

describe("provider selection", () => {
  it("is disabled unless SOCIAL_PROFILE_SOURCE is exactly fixture", () => {
    expect(getSocialProfileSource({}).id).toBe("disabled");
    expect(getSocialProfileSource({ SOCIAL_PROFILE_SOURCE: "x" }).id).toBe("disabled");
    expect(getSocialProfileSource({ SOCIAL_PROFILE_SOURCE: "Fixture" }).id).toBe("disabled");
    expect(getSocialProfileSource({ SOCIAL_PROFILE_SOURCE: "fixture" }).id).toBe("fixture");
  });

  it("ignores the fixture source in production, whatever the variable says", () => {
    expect(getSocialProfileSource({ SOCIAL_PROFILE_SOURCE: "fixture", VERCEL_ENV: "production" }).id).toBe("disabled");
    expect(getSocialProfileSource({ SOCIAL_PROFILE_SOURCE: "fixture", VERCEL_ENV: "preview" }).id).toBe("fixture");
  });

  it("reports whether fetching can work", () => {
    expect(isSocialFetchEnabled({})).toBe(false);
    expect(isSocialFetchEnabled({ SOCIAL_PROFILE_SOURCE: "fixture" })).toBe(true);
  });
});

describe("disabled source", () => {
  it("fetches nothing", async () => {
    expect(disabledSocialSource.supports("x")).toBe(false);
    expect(await disabledSocialSource.fetchProfile("x", "faro_test_run")).toEqual({ status: "unavailable", reason: "disabled" });
  });
});

describe("fixture source", () => {
  it("returns an invented profile with at most the post limit", async () => {
    const result = await fixtureSocialSource.fetchProfile("x", "faro_test_run");
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.profile.handle).toBe("faro_test_run");
    expect(result.profile.bio).toContain("Mendoza");
    expect(result.profile.posts.length).toBeLessThanOrEqual(SOCIAL_POST_LIMIT);
    expect(result.profile.posts.some((post) => post.isRepost)).toBe(true);
  });

  it("matches handles case-insensitively and ignores a leading @", async () => {
    const result = await fixtureSocialSource.fetchProfile("x", "@Faro_Test_DEV");
    expect(result.status).toBe("ok");
  });

  it("never returns data for a handle it doesn't know (so no real person's profile)", async () => {
    expect(await fixtureSocialSource.fetchProfile("x", "emiliano")).toEqual({ status: "not_found" });
    expect(await fixtureSocialSource.fetchProfile("x", "faro_test_empty")).toEqual({ status: "not_found" });
  });

  it("only supports X, and every fixture handle is a valid X handle", async () => {
    expect(fixtureSocialSource.supports("x")).toBe(true);
    expect(fixtureSocialSource.supports("github")).toBe(false);
    expect(await fixtureSocialSource.fetchProfile("github", "faro_test_run")).toEqual({ status: "unavailable", reason: "not_configured" });
    for (const handle of FIXTURE_HANDLES) {
      expect(handle).toMatch(/^faro_test_[a-z]+$/);
      expect(handle.length).toBeLessThanOrEqual(15);
    }
  });
});
