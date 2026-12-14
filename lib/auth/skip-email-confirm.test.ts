import { describe, expect, it, vi } from "vitest";
import { confirmAuthEmail, createConfirmedUser, sessionOwnsEmail, type AdminAuthClient } from "./skip-email-confirm";

function adminWith(createUser: ReturnType<typeof vi.fn>, updateUserById = vi.fn()): AdminAuthClient {
  return { auth: { admin: { createUser, updateUserById } } } as unknown as AdminAuthClient;
}

describe("createConfirmedUser", () => {
  it("creates the user already confirmed with the sign-up metadata", async () => {
    const createUser = vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    const metadata = { is_adult_confirmed: true, conduct_accepted: true, conduct_version: "v" };
    const result = await createConfirmedUser(adminWith(createUser), { email: "skip-test-1@example.test", password: "pw", metadata });
    expect(result).toEqual({ ok: true, userId: "user-1" });
    expect(createUser).toHaveBeenCalledWith({ email: "skip-test-1@example.test", password: "pw", email_confirm: true, user_metadata: metadata });
  });

  it("maps an existing email to email_in_use", async () => {
    const byCode = vi.fn().mockResolvedValue({ data: { user: null }, error: { code: "email_exists", message: "x" } });
    expect(await createConfirmedUser(adminWith(byCode), { email: "a@example.test", password: "pw", metadata: {} })).toEqual({ ok: false, code: "email_in_use" });
    const byMessage = vi.fn().mockResolvedValue({ data: { user: null }, error: { message: "A user with this email address has already been registered" } });
    expect(await createConfirmedUser(adminWith(byMessage), { email: "a@example.test", password: "pw", metadata: {} })).toEqual({ ok: false, code: "email_in_use" });
  });

  it("maps a bad email to invalid_email and anything else to signup_failed", async () => {
    const bad = vi.fn().mockResolvedValue({ data: { user: null }, error: { message: "Unable to validate email address: invalid format" } });
    expect(await createConfirmedUser(adminWith(bad), { email: "nope", password: "pw", metadata: {} })).toEqual({ ok: false, code: "invalid_email" });
    const other = vi.fn().mockResolvedValue({ data: { user: null }, error: { message: "database error" } });
    expect(await createConfirmedUser(adminWith(other), { email: "a@example.test", password: "pw", metadata: {} })).toEqual({ ok: false, code: "signup_failed" });
  });
});

describe("confirmAuthEmail", () => {
  it("confirms the given user through the admin API", async () => {
    const update = vi.fn().mockResolvedValue({ data: {}, error: null });
    expect(await confirmAuthEmail(adminWith(vi.fn(), update), "user-2")).toBe(true);
    expect(update).toHaveBeenCalledWith("user-2", { email_confirm: true });
  });

  it("reports failure", async () => {
    const update = vi.fn().mockResolvedValue({ data: null, error: { message: "nope" } });
    expect(await confirmAuthEmail(adminWith(vi.fn(), update), "user-2")).toBe(false);
  });
});

describe("sessionOwnsEmail", () => {
  it("accepts the signed-in account's own email, ignoring case and spaces", () => {
    expect(sessionOwnsEmail("Skip-Test-1@example.test", " skip-test-1@example.test ")).toBe(true);
  });
  it("accepts an empty email on the code screen (the session decides)", () => {
    expect(sessionOwnsEmail("skip-test-1@example.test", "")).toBe(true);
  });
  it("refuses another account's email", () => {
    expect(sessionOwnsEmail("skip-test-1@example.test", "someone-else@example.test")).toBe(false);
  });
  it("refuses when nobody is signed in", () => {
    expect(sessionOwnsEmail(null, "skip-test-1@example.test")).toBe(false);
    expect(sessionOwnsEmail(undefined, "")).toBe(false);
  });
});

describe("hasAuthAdminKey", () => {
  it("is true only when both the URL and the service role key are set", async () => {
    const { hasAuthAdminKey } = await import("./skip-email-confirm");
    expect(hasAuthAdminKey({ NEXT_PUBLIC_SUPABASE_URL: "http://x", SUPABASE_SERVICE_ROLE_KEY: "k" })).toBe(true);
    expect(hasAuthAdminKey({ NEXT_PUBLIC_SUPABASE_URL: "http://x" })).toBe(false);
    expect(hasAuthAdminKey({ SUPABASE_SERVICE_ROLE_KEY: "k" })).toBe(false);
  });
});
