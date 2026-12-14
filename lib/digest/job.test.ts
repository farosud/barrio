import { describe, expect, it, vi } from "vitest";
import { getIsoWeek } from "./iso-week";
import { runDigestJob, type DigestCandidate, type DigestRepo } from "./job";
import type { DigestContent } from "./content";

const MENDOZA = "America/Argentina/Mendoza";

function content(overrides: Partial<DigestContent> = {}): DigestContent {
  return {
    isoYear: 2026,
    isoWeek: 51,
    timeZone: MENDOZA,
    sections: [{ communityId: "c1", communitySlug: "faro", communityName: "faro", picks: [], moreCount: 0 }],
    idea: null,
    weekHref: "/c/faro",
    ...overrides,
  };
}

/**
 * A tiny in-memory DigestRepo so runDigestJob's own logic (order of checks,
 * short-circuiting, dedupe) can be tested without Postgres - same idea as
 * lib/push/testing.ts's fake store. buildContent computes the real ISO
 * week for whatever `now`/zone it was called with (lib/digest/iso-week.ts,
 * already covered on its own in iso-week.test.ts) so the dedupe tests below
 * exercise real week numbers instead of a fixture that never changes.
 */
function createFakeDigestRepo(candidates: DigestCandidate[], options: { enabled?: Record<string, boolean> } = {}) {
  const sentKeys = new Set<string>();
  const buildContent = vi.fn(async (_userId: string, now: Date, timeZone: string) => {
    const { isoYear, isoWeek } = getIsoWeek(now, timeZone);
    return content({ timeZone, isoYear, isoWeek });
  });
  const isDigestEnabled = vi.fn(async (userId: string) => options.enabled?.[userId] ?? true);
  const markSent = vi.fn(async (userId: string, isoYear: number, isoWeek: number) => {
    const key = `${userId}:${isoYear}-${isoWeek}`;
    if (sentKeys.has(key)) return false;
    sentKeys.add(key);
    return true;
  });

  const repo: DigestRepo = {
    listCandidates: async () => candidates,
    isDigestEnabled,
    buildContent,
    markSent,
  };
  return { repo, buildContent, isDigestEnabled, markSent, sentKeys };
}

// A Monday 09:00 instant in Mendoza (UTC-3, no DST) - 12:00 UTC.
const MONDAY_9AM_MENDOZA = new Date("2026-03-02T12:00:00Z");
const TUESDAY_9AM_MENDOZA = new Date("2026-03-03T12:00:00Z");

describe("runDigestJob", () => {
  it("only builds and sends for members who are actually due right now", async () => {
    const due: DigestCandidate = { userId: "due-member", communityTimeZone: MENDOZA, profileTimeZone: null };
    // At MONDAY_9AM_MENDOZA (2026-03-02T12:00:00Z) it is already 13:00 in
    // Madrid (CET, UTC+1 in March), not 09:00 - so this member is not due.
    const notDue: DigestCandidate = { userId: "not-due-member", communityTimeZone: "Europe/Madrid", profileTimeZone: null };
    const { repo, buildContent, markSent } = createFakeDigestRepo([due, notDue]);

    const result = await runDigestJob(repo, MONDAY_9AM_MENDOZA);

    expect(result).toEqual({ scanned: 2, due: 1, sent: 1, skippedDisabled: 0, skippedAlreadySent: 0, heldForQuietHours: 0, skippedNoCommunity: 0 });
    expect(buildContent).toHaveBeenCalledTimes(1);
    expect(buildContent).toHaveBeenCalledWith("due-member", MONDAY_9AM_MENDOZA, MENDOZA);
    expect(markSent).toHaveBeenCalledTimes(1);
  });

  it("nobody is due outside the Monday 09:00 hour", async () => {
    const { repo, buildContent } = createFakeDigestRepo([{ userId: "m1", communityTimeZone: MENDOZA, profileTimeZone: null }]);
    const result = await runDigestJob(repo, TUESDAY_9AM_MENDOZA);
    expect(result).toMatchObject({ scanned: 1, due: 0, sent: 0 });
    expect(buildContent).not.toHaveBeenCalled();
  });

  it("the member's own profile time zone overrides their community's, for the due-check", async () => {
    // 2026-06-01T07:00:00Z is 09:00 in Madrid (CEST, UTC+2) that Monday,
    // but only 04:00 the same day in Mendoza (UTC-3) - a member whose
    // community is in Mendoza but who set a Madrid profile zone must be
    // due at the Madrid instant, not whenever it is 09:00 in Mendoza.
    const madridMonday9am = new Date("2026-06-01T07:00:00Z"); // 09:00 CEST
    const candidate: DigestCandidate = { userId: "madrid-member", communityTimeZone: MENDOZA, profileTimeZone: "Europe/Madrid" };
    const { repo, buildContent } = createFakeDigestRepo([candidate]);

    const result = await runDigestJob(repo, madridMonday9am);

    expect(result).toMatchObject({ due: 1, sent: 1 });
    expect(buildContent).toHaveBeenCalledWith("madrid-member", madridMonday9am, "Europe/Madrid");
  });

  it("the digest-off setting short-circuits a send: buildContent and markSent are never called", async () => {
    const candidate: DigestCandidate = { userId: "turned-off", communityTimeZone: MENDOZA, profileTimeZone: null };
    const { repo, buildContent, markSent, isDigestEnabled } = createFakeDigestRepo([candidate], { enabled: { "turned-off": false } });

    const result = await runDigestJob(repo, MONDAY_9AM_MENDOZA);

    expect(result).toEqual({ scanned: 1, due: 1, sent: 0, skippedDisabled: 1, skippedAlreadySent: 0, heldForQuietHours: 0, skippedNoCommunity: 0 });
    expect(isDigestEnabled).toHaveBeenCalledWith("turned-off");
    expect(buildContent).not.toHaveBeenCalled();
    expect(markSent).not.toHaveBeenCalled();
  });

  it("dedupes per member per ISO week: a second due run the same week sends nothing more", async () => {
    const candidate: DigestCandidate = { userId: "repeat-member", communityTimeZone: MENDOZA, profileTimeZone: null };
    const { repo } = createFakeDigestRepo([candidate]);

    const first = await runDigestJob(repo, MONDAY_9AM_MENDOZA);
    // The hourly cron landing again inside the same 09:00-09:59 window (a
    // retry, or two schedulers overlapping) must not send twice.
    const second = await runDigestJob(repo, new Date(MONDAY_9AM_MENDOZA.getTime() + 20 * 60 * 1000));

    expect(first).toMatchObject({ sent: 1, skippedAlreadySent: 0 });
    expect(second).toMatchObject({ sent: 0, skippedAlreadySent: 1 });
  });

  it("a different ISO week for the same member is sent again", async () => {
    const candidate: DigestCandidate = { userId: "weekly-member", communityTimeZone: MENDOZA, profileTimeZone: null };
    const { repo } = createFakeDigestRepo([candidate]);

    const thisWeek = await runDigestJob(repo, MONDAY_9AM_MENDOZA);
    const nextMonday = new Date(MONDAY_9AM_MENDOZA.getTime() + 7 * 24 * 60 * 60 * 1000);
    const nextWeek = await runDigestJob(repo, nextMonday);

    expect(thisWeek).toMatchObject({ sent: 1 });
    expect(nextWeek).toMatchObject({ sent: 1 });
  });

  it("a member in no community by the time content is built is counted, not sent", async () => {
    const candidate: DigestCandidate = { userId: "no-community", communityTimeZone: MENDOZA, profileTimeZone: null };
    const repo: DigestRepo = {
      listCandidates: async () => [candidate],
      isDigestEnabled: async () => true,
      buildContent: async () => null,
      markSent: async () => true,
    };

    const result = await runDigestJob(repo, MONDAY_9AM_MENDOZA);
    expect(result).toMatchObject({ due: 1, sent: 0, skippedNoCommunity: 1 });
  });
});
