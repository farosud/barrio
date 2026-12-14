// P0G-13: the weekly digest's scheduled job - GET /api/cron/digest and
// `pnpm job:digest`. Runs hourly (members are spread across time zones,
// spec 3.10) and only actually sends to whoever's local wall clock is
// currently Monday 09:00, deduped per (member, ISO week) so a retried or
// doubled run never sends the same week's digest twice.
//
// Same split as lib/push/job.ts: a pure core (runDigestJob) over a small
// DigestRepo interface, so the due-check / quiet-hours gate / off-switch /
// dedupe logic is unit tested with a fake (lib/digest/job.test.ts) without
// touching Postgres, and a thin real implementation
// (createSupabaseDigestRepo) that does the actual reads and writes.
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseForMember, mintMemberJwt } from "@/lib/mcp/auth";
import { shouldHoldForQuietHours } from "@/lib/push/quiet-hours";
import { buildDigestContent, type DigestContent } from "./content";
import { isDigestDueNow } from "./due";
import { digestDedupeKey } from "./iso-week";
import { resolveMemberTimeZone } from "./zone";

export const DIGEST_NOTIFICATION_TYPE = "weekly_digest";

export type DigestCandidate = {
  userId: string;
  /** The oldest community this member joined - the fallback zone when they have no profile override. */
  communityTimeZone: string;
  profileTimeZone: string | null;
};

export type DigestJobResult = {
  /** Members with at least one active membership. */
  scanned: number;
  /** Of those, how many were due (their resolved zone currently reads Monday 09:00). */
  due: number;
  sent: number;
  /** Due, but the member turned the weekly digest off (notification_preferences.in_app_enabled = false) - never built, never sent. */
  skippedDisabled: number;
  /** Due and on, but this member/week's notice already exists (a previous run this same hour, or a retry). */
  skippedAlreadySent: number;
  /** Due, but held by the same 23:00-08:00 gate every other push goes through - should never actually happen at 09:00, kept for consistency/safety. */
  heldForQuietHours: number;
  /** Due, but somehow in no community by the time content was built (a membership removed mid-run). */
  skippedNoCommunity: number;
};

const EMPTY_RESULT: DigestJobResult = {
  scanned: 0,
  due: 0,
  sent: 0,
  skippedDisabled: 0,
  skippedAlreadySent: 0,
  heldForQuietHours: 0,
  skippedNoCommunity: 0,
};

/** The job's data layer - real reads/writes behind a small interface, so the core loop below can be tested with a fake. */
export interface DigestRepo {
  listCandidates(): Promise<DigestCandidate[]>;
  /** notification_preferences.in_app_enabled for ('weekly_digest') - true (on) when no row exists, same "missing row means on" rule as every other type. */
  isDigestEnabled(userId: string): Promise<boolean>;
  buildContent(userId: string, now: Date, timeZone: string): Promise<DigestContent | null>;
  /** Writes the notice for this member/week. True the first time (newly sent); false when that dedupe key already existed. */
  markSent(userId: string, isoYear: number, isoWeek: number, content: DigestContent): Promise<boolean>;
}

/**
 * One pass over every candidate member. Order of checks matters: the due
 * check and the quiet-hours gate are cheap and need no extra read, so they
 * run before the off-switch check (one more read), which itself runs
 * before buildContent/markSent (the expensive part - a per-member RLS read
 * across every one of their communities) - a member who is not due, or who
 * turned the digest off, never causes either of those.
 */
export async function runDigestJob(repo: DigestRepo, now: Date = new Date()): Promise<DigestJobResult> {
  const result: DigestJobResult = { ...EMPTY_RESULT };
  const candidates = await repo.listCandidates();
  result.scanned = candidates.length;

  for (const candidate of candidates) {
    const zone = resolveMemberTimeZone(candidate.communityTimeZone, candidate.profileTimeZone);
    if (!isDigestDueNow(now, zone)) continue;
    result.due += 1;

    // Same gate every other push goes through (lib/push/job.ts), reused
    // unchanged - 09:00 is never inside 23:00-08:00, so this should never
    // actually hold anything, but the send path stays consistent with
    // every other notification rather than assuming that can't change.
    if (shouldHoldForQuietHours(DIGEST_NOTIFICATION_TYPE, now, zone)) {
      result.heldForQuietHours += 1;
      continue;
    }

    if (!(await repo.isDigestEnabled(candidate.userId))) {
      result.skippedDisabled += 1;
      continue;
    }

    const content = await repo.buildContent(candidate.userId, now, zone);
    if (!content) {
      result.skippedNoCommunity += 1;
      continue;
    }

    const inserted = await repo.markSent(candidate.userId, content.isoYear, content.isoWeek, content);
    if (inserted) result.sent += 1;
    else result.skippedAlreadySent += 1;
  }

  return result;
}

/** notifications.payload for a weekly_digest row - snake_case, read back by lib/notifications/inbox.ts's describeWeeklyDigestNotice(). */
function toDigestPayload(content: DigestContent): Record<string, unknown> {
  return {
    week_href: content.weekHref,
    sections: content.sections.map((section) => ({
      community_id: section.communityId,
      community_slug: section.communitySlug,
      community_name: section.communityName,
      more_count: section.moreCount,
      picks: section.picks.map((pick) => ({ event_id: pick.eventId, title: pick.title, start_at: pick.startAt, reason: pick.reason })),
    })),
    idea: content.idea
      ? { title: content.idea.title, line: content.idea.line, reason: content.idea.reason, community_slug: content.idea.communitySlug }
      : null,
  };
}

/**
 * The real DigestRepo: plain table reads with the service role (same style
 * as lib/events/resync-job.ts - no RLS to bypass, no new SECURITY DEFINER
 * function needed for any of this), except buildContent, which runs as the
 * member themself through a 60-second JWT minted the same way the MCP
 * server does it (lib/mcp/auth.ts, ticket 011) - so a digest can never
 * contain anything that member's own RLS wouldn't already let them read.
 */
export function createSupabaseDigestRepo(supabase: SupabaseClient): DigestRepo {
  return {
    async listCandidates() {
      const { data: memberships, error } = await supabase
        .from("memberships")
        .select("user_id, community_id, created_at")
        .order("created_at", { ascending: true });
      if (error) throw new Error(error.message);
      if (!memberships || memberships.length === 0) return [];

      const communityIds = [...new Set(memberships.map((row) => row.community_id as string))];
      const { data: communities, error: communitiesError } = await supabase.from("communities").select("id, time_zone").in("id", communityIds);
      if (communitiesError) throw new Error(communitiesError.message);
      const zoneByCommunity = new Map((communities ?? []).map((row) => [row.id as string, row.time_zone as string]));

      // memberships is already ordered oldest-first, so the first row seen
      // per user is their oldest community - same tie-break
      // lib/digest/content.ts's listMemberCommunitiesWithZone uses.
      const communityZoneByUser = new Map<string, string>();
      for (const row of memberships) {
        const userId = row.user_id as string;
        if (communityZoneByUser.has(userId)) continue;
        const zone = zoneByCommunity.get(row.community_id as string);
        if (zone) communityZoneByUser.set(userId, zone);
      }

      const userIds = [...communityZoneByUser.keys()];
      if (userIds.length === 0) return [];
      const { data: profiles, error: profilesError } = await supabase.from("profile_private").select("user_id, time_zone").in("user_id", userIds);
      if (profilesError) throw new Error(profilesError.message);
      const profileZoneByUser = new Map((profiles ?? []).map((row) => [row.user_id as string, row.time_zone as string | null]));

      return userIds.map((userId) => ({
        userId,
        communityTimeZone: communityZoneByUser.get(userId) as string,
        profileTimeZone: profileZoneByUser.get(userId) ?? null,
      }));
    },

    async isDigestEnabled(userId) {
      const { data, error } = await supabase
        .from("notification_preferences")
        .select("in_app_enabled")
        .eq("user_id", userId)
        .eq("type", DIGEST_NOTIFICATION_TYPE)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data ? data.in_app_enabled !== false : true;
    },

    async buildContent(userId, now, timeZone) {
      const memberJwt = await mintMemberJwt(userId);
      const memberClient = createSupabaseForMember(memberJwt);
      return buildDigestContent(memberClient, userId, now, timeZone);
    },

    async markSent(userId, isoYear, isoWeek, content) {
      const { data, error } = await supabase
        .from("notifications")
        .upsert(
          {
            user_id: userId,
            type: DIGEST_NOTIFICATION_TYPE,
            payload: toDigestPayload(content),
            dedupe_key: digestDedupeKey(userId, isoYear, isoWeek),
          },
          { onConflict: "dedupe_key", ignoreDuplicates: true },
        )
        .select("id");
      if (error) throw new Error(error.message);
      return (data?.length ?? 0) > 0;
    },
  };
}

/** What the cron route and `pnpm job:digest` call - same shape as lib/push/job.ts's sendPendingPushes. */
export async function sendWeeklyDigests(supabase: SupabaseClient, now: Date = new Date()): Promise<DigestJobResult> {
  return runDigestJob(createSupabaseDigestRepo(supabase), now);
}
