import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type AdminCommunity = {
  communityId: string;
  slug: string;
  name: string;
  memberCount: number;
  plansThisWeek: number;
  openReports: number;
  suspendedAt: string | null;
};

export type AdminReportTargetType = "event" | "user" | "feedback";

export type AdminReport = {
  reportId: string;
  targetType: AdminReportTargetType;
  targetId: string;
  communityId: string | null;
  communitySlug: string | null;
  communityName: string | null;
  targetLabel: string | null;
  reason: string;
  details: string | null;
  status: string;
  createdAt: string;
  reporterName: string | null;
};

export type AdminUserSearchResult = {
  userId: string;
  displayName: string | null;
  platformSuspendedAt: string | null;
};

type Row = Record<string, unknown>;

async function rpcRows(supabase: SupabaseServerClient, fn: string, args: Record<string, unknown> = {}): Promise<Row[]> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return (data ?? []) as Row[];
}

async function rpcVoid(supabase: SupabaseServerClient, fn: string, args: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
}

/** The link back to the reported content a staff member can follow from /admin, or null if there is nowhere to send them (e.g. a feedback report, or a report with no resolved community). */
export function adminReportHref(report: Pick<AdminReport, "targetType" | "targetId" | "communitySlug">): string | null {
  if (!report.communitySlug) return null;
  if (report.targetType === "event") return `/c/${report.communitySlug}/events/${report.targetId}`;
  if (report.targetType === "user") return `/c/${report.communitySlug}/members/${report.targetId}`;
  return null;
}

export async function getAdminCommunities(supabase: SupabaseServerClient): Promise<AdminCommunity[]> {
  const rows = await rpcRows(supabase, "admin_list_communities");
  return rows.map((row) => ({
    communityId: row.community_id as string,
    slug: row.slug as string,
    name: row.name as string,
    memberCount: Number(row.member_count ?? 0),
    plansThisWeek: Number(row.plans_this_week ?? 0),
    openReports: Number(row.open_reports ?? 0),
    suspendedAt: (row.suspended_at as string | null) ?? null,
  }));
}

export async function getAdminOpenReports(supabase: SupabaseServerClient): Promise<AdminReport[]> {
  const rows = await rpcRows(supabase, "admin_list_open_reports");
  return rows.map((row) => ({
    reportId: row.report_id as string,
    targetType: row.target_type as AdminReportTargetType,
    targetId: row.target_id as string,
    communityId: (row.community_id as string | null) ?? null,
    communitySlug: (row.community_slug as string | null) ?? null,
    communityName: (row.community_name as string | null) ?? null,
    targetLabel: (row.target_label as string | null) ?? null,
    reason: row.reason as string,
    details: (row.details as string | null) ?? null,
    status: row.status as string,
    createdAt: row.created_at as string,
    reporterName: (row.reporter_name as string | null) ?? null,
  }));
}

export async function searchAdminUsers(supabase: SupabaseServerClient, query: string): Promise<AdminUserSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const rows = await rpcRows(supabase, "admin_search_users", { p_query: q });
  return rows.map((row) => ({
    userId: row.user_id as string,
    displayName: (row.display_name as string | null) ?? null,
    platformSuspendedAt: (row.platform_suspended_at as string | null) ?? null,
  }));
}

export async function suspendUser(supabase: SupabaseServerClient, targetUserId: string, reason: string): Promise<void> {
  await rpcVoid(supabase, "admin_suspend_user", { p_target_user_id: targetUserId, p_reason: reason });
}

export async function unsuspendUser(supabase: SupabaseServerClient, targetUserId: string, reason: string): Promise<void> {
  await rpcVoid(supabase, "admin_unsuspend_user", { p_target_user_id: targetUserId, p_reason: reason });
}

export async function suspendCommunity(supabase: SupabaseServerClient, targetCommunityId: string, reason: string): Promise<void> {
  await rpcVoid(supabase, "admin_suspend_community", { p_target_community_id: targetCommunityId, p_reason: reason });
}

export async function unsuspendCommunity(supabase: SupabaseServerClient, targetCommunityId: string, reason: string): Promise<void> {
  await rpcVoid(supabase, "admin_unsuspend_community", { p_target_community_id: targetCommunityId, p_reason: reason });
}
