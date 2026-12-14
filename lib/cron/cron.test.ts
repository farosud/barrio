// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jobs = vi.hoisted(() => ({
  openDueWaves: vi.fn(async () => 2),
  markDueNoShows: vi.fn(async () => 3),
  promoteTrustedHosts: vi.fn(async () => 4),
  sendPendingPushes: vi.fn(async () => ({ enabled: false, sent: 0, removedSubscriptions: 0, retryLater: 0, failed: 0, skipped: 0 })),
  enqueueDueReminders: vi.fn(async () => [{ kind: "reminder_24h", insertedCount: 1 }]),
  sendPendingEmails: vi.fn(async () => ({ sent: 0, skippedByPreference: 0, skippedDisabled: true })),
  resyncImportedEvents: vi.fn(async () => ({ checked: 2, changed: 1, unchanged: 1, failed: 0 })),
  sendWeeklyDigests: vi.fn(async () => ({
    scanned: 5,
    due: 1,
    sent: 1,
    skippedDisabled: 0,
    skippedAlreadySent: 0,
    heldForQuietHours: 0,
    skippedNoCommunity: 0,
  })),
  hardDeleteDueAccounts: vi.fn(async () => ({ due: 2, deleted: 2, failed: 0 })),
  runWaitlistCron: vi.fn(async () => ({ offersCreated: 1, offersExpired: 1, promptsCreated: 2, promptsExpiredToMaybe: 1, promptsExpiredKept: 1 })),
  createClient: vi.fn(() => ({ fake: "service-role-client" })),
}));
vi.mock("@/lib/waves/job", () => ({ openDueWaves: jobs.openDueWaves }));
vi.mock("@/lib/reliability/job", () => ({ markDueNoShows: jobs.markDueNoShows }));
vi.mock("@/lib/events/resync-job", () => ({ resyncImportedEvents: jobs.resyncImportedEvents }));
vi.mock("@/lib/account/hard-delete-job", () => ({ hardDeleteDueAccounts: jobs.hardDeleteDueAccounts }));
vi.mock("@/lib/promotion/job", () => ({ promoteTrustedHosts: jobs.promoteTrustedHosts }));
vi.mock("@/lib/push/job", () => ({ sendPendingPushes: jobs.sendPendingPushes }));
vi.mock("@/lib/notifications/job", () => ({ enqueueDueReminders: jobs.enqueueDueReminders, sendPendingEmails: jobs.sendPendingEmails }));
vi.mock("@/lib/digest/job", () => ({ sendWeeklyDigests: jobs.sendWeeklyDigests }));
vi.mock("@/lib/waitlist/job", () => ({ runWaitlistCron: jobs.runWaitlistCron }));
vi.mock("@supabase/supabase-js", () => ({ createClient: jobs.createClient }));

import { isAuthorizedCronRequest } from "./auth";
import { createCronClient } from "./client";
import { GET as wavesGet } from "@/app/api/cron/waves/route";
import { GET as noShowsGet } from "@/app/api/cron/no-shows/route";
import { GET as promotionGet } from "@/app/api/cron/promotion/route";
import { GET as linkResyncGet } from "@/app/api/cron/link-resync/route";
import { GET as accountDeletionGet } from "@/app/api/cron/account-deletion/route";
import { GET as pushGet } from "@/app/api/cron/push/route";
import { GET as remindersGet } from "@/app/api/cron/reminders/route";
import { GET as digestGet } from "@/app/api/cron/digest/route";
import { GET as waitlistGet } from "@/app/api/cron/waitlist/route";

// A made-up value, not a real secret.
const SECRET = "test-cron-secret-not-real";

const routes = {
  waves: { get: wavesGet, job: jobs.openDueWaves, result: { opened: 2 } },
  "no-shows": { get: noShowsGet, job: jobs.markDueNoShows, result: { marked: 3 } },
  promotion: { get: promotionGet, job: jobs.promoteTrustedHosts, result: { promoted: 4 } },
  push: { get: pushGet, job: jobs.sendPendingPushes, result: { enabled: false, sent: 0, removedSubscriptions: 0, retryLater: 0, failed: 0, skipped: 0 } },
  "link-resync": { get: linkResyncGet, job: jobs.resyncImportedEvents, result: { checked: 2, changed: 1, unchanged: 1, failed: 0 } },
  "account-deletion": { get: accountDeletionGet, job: jobs.hardDeleteDueAccounts, result: { due: 2, deleted: 2, failed: 0 } },
  waitlist: { get: waitlistGet, job: jobs.runWaitlistCron, result: { offersCreated: 1, offersExpired: 1, promptsCreated: 2, promptsExpiredToMaybe: 1, promptsExpiredKept: 1 } },
  reminders: { get: remindersGet, job: jobs.enqueueDueReminders, result: undefined },
  digest: {
    get: digestGet,
    job: jobs.sendWeeklyDigests,
    result: { scanned: 5, due: 1, sent: 1, skippedDisabled: 0, skippedAlreadySent: 0, heldForQuietHours: 0, skippedNoCommunity: 0 },
  },
} as const;

function request(path: string, authorization?: string): Request {
  return new Request(`https://barrio.example.test/api/cron/${path}`, { headers: authorization ? { authorization } : {} });
}

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", SECRET);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.example.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-not-real");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("isAuthorizedCronRequest", () => {
  it("accepts exactly the bearer secret", () => {
    expect(isAuthorizedCronRequest(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });
  it("refuses a missing, wrong, differently-cased scheme, empty or prefixed value", () => {
    expect(isAuthorizedCronRequest(null, SECRET)).toBe(false);
    expect(isAuthorizedCronRequest("", SECRET)).toBe(false);
    expect(isAuthorizedCronRequest("Bearer wrong", SECRET)).toBe(false);
    expect(isAuthorizedCronRequest(SECRET, SECRET)).toBe(false);
    expect(isAuthorizedCronRequest(`Basic ${SECRET}`, SECRET)).toBe(false);
    expect(isAuthorizedCronRequest(`Bearer ${SECRET}x`, SECRET)).toBe(false);
    expect(isAuthorizedCronRequest("Bearer ", SECRET)).toBe(false);
  });
  it("refuses everything when no secret is configured", () => {
    expect(isAuthorizedCronRequest("Bearer ", "")).toBe(false);
    expect(isAuthorizedCronRequest("Bearer undefined", undefined)).toBe(false);
  });
});

describe("createCronClient", () => {
  it("builds a service-role client without persisting a session", () => {
    createCronClient();
    expect(jobs.createClient).toHaveBeenCalledWith("https://project.example.test", "service-role-not-real", {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  });
  it("throws when the env is missing", () => {
    expect(() => createCronClient({})).toThrow(/Missing/);
  });
});

describe.each(Object.entries(routes))("GET /api/cron/%s", (name, route) => {
  it("answers 401 with no Authorization header and runs nothing", async () => {
    const response = await route.get(request(name));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
    expect(route.job).not.toHaveBeenCalled();
    expect(jobs.createClient).not.toHaveBeenCalled();
  });

  it("answers 401 with a wrong secret", async () => {
    const response = await route.get(request(name, "Bearer nope"));
    expect(response.status).toBe(401);
    expect(route.job).not.toHaveBeenCalled();
  });

  it("answers 401 for everyone when CRON_SECRET is not set", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const response = await route.get(request(name, "Bearer "));
    expect(response.status).toBe(401);
    expect(route.job).not.toHaveBeenCalled();
  });

  it("runs the job with the service-role client and answers 200 with its result", async () => {
    const response = await route.get(request(name, `Bearer ${SECRET}`));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body).toMatchObject({ job: name, ok: true });
    expect(typeof body.ranAt).toBe("string");
    expect(route.job).toHaveBeenCalledTimes(1);
    expect((route.job.mock.calls[0] as unknown[])[0]).toEqual({ fake: "service-role-client" });
    if (route.result) expect(body.result).toEqual(route.result);
  });

  it("answers 500 with the error when the job throws, never a 200", async () => {
    route.job.mockRejectedValueOnce(new Error("boom"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await route.get(request(name, `Bearer ${SECRET}`));
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ job: name, ok: false, error: "boom" });
  });
});

describe("the reminders route", () => {
  it("returns what was enqueued and the email step's outcome, and builds links from APP_BASE_URL when set", async () => {
    vi.stubEnv("APP_BASE_URL", "https://app.example.test");
    const response = await remindersGet(request("reminders", `Bearer ${SECRET}`));
    expect(await response.json()).toMatchObject({
      result: { enqueued: [{ kind: "reminder_24h", insertedCount: 1 }], emails: { sent: 0, skippedDisabled: true } },
    });
    expect(jobs.sendPendingEmails).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ origin: "https://app.example.test" }));
  });
});
