import { describe, expect, it } from "vitest";
import { mergeWebPushEnv, readWebPushEnv, upsertEnvValues } from "./env-file";

describe("readWebPushEnv", () => {
  it("reads only the WEB_PUSH_* names, skipping empty ones", () => {
    const text = [
      "# local",
      "NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321",
      "EMAIL_TO_LOCAL_MAILPIT=true",
      "WEB_PUSH_ENABLED=true",
      'WEB_PUSH_VAPID_PUBLIC_KEY="public-placeholder"',
      "WEB_PUSH_VAPID_PRIVATE_KEY=",
      "WEB_PUSH_SUBJECT=mailto:dev@example.test",
    ].join("\n");
    expect(readWebPushEnv(text)).toEqual({
      WEB_PUSH_ENABLED: "true",
      WEB_PUSH_VAPID_PUBLIC_KEY: "public-placeholder",
      WEB_PUSH_SUBJECT: "mailto:dev@example.test",
    });
  });
});

describe("mergeWebPushEnv", () => {
  it("adds the file's WEB_PUSH_* values and nothing else", () => {
    const merged = mergeWebPushEnv({ HOME: "/home/dev" }, "WEB_PUSH_ENABLED=true\nEMAIL_TO_LOCAL_MAILPIT=true\n");
    expect(merged).toEqual({ HOME: "/home/dev", WEB_PUSH_ENABLED: "true" });
  });

  it("lets the real environment win", () => {
    expect(mergeWebPushEnv({ WEB_PUSH_ENABLED: "false" }, "WEB_PUSH_ENABLED=true\n").WEB_PUSH_ENABLED).toBe("false");
  });

  it("returns the env untouched when there is no file", () => {
    const env = { HOME: "/home/dev" };
    expect(mergeWebPushEnv(env, null)).toBe(env);
  });
});

describe("upsertEnvValues", () => {
  it("appends new names to an empty file", () => {
    expect(upsertEnvValues("", { A: "1", B: "2" })).toBe("A=1\nB=2\n");
  });

  it("replaces an existing line in place and keeps every other line", () => {
    const before = "# comment\nFIRST=one\nWEB_PUSH_VAPID_PUBLIC_KEY=old\n\nLAST=three\n";
    expect(upsertEnvValues(before, { WEB_PUSH_VAPID_PUBLIC_KEY: "new", WEB_PUSH_VAPID_PRIVATE_KEY: "added" })).toBe(
      "# comment\nFIRST=one\nWEB_PUSH_VAPID_PUBLIC_KEY=new\n\nLAST=three\nWEB_PUSH_VAPID_PRIVATE_KEY=added\n",
    );
  });

  it("handles a file with no trailing newline and an empty existing value", () => {
    expect(upsertEnvValues("WEB_PUSH_ENABLED=\nOTHER=x", { WEB_PUSH_ENABLED: "true" })).toBe("WEB_PUSH_ENABLED=true\nOTHER=x\n");
  });
});
