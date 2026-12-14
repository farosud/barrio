import type { createClient } from "@/lib/supabase/server";
import type { MemberRole } from "@/lib/policy";
import type { PaletteKey } from "@/lib/communities/palette";
import { nameOrNull } from "@/lib/profile/labels";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type AccessMode = "public" | "request" | "invite_only";
export type PromotionMode = "auto" | "manual";
export type ReportStatus = "recibido" | "en_revision" | "resuelto";

export type PanelCounts = { openReports: number; members: number; suspended: number; activeInvites: number };

export type PanelMember = {
  userId: string;
  displayName: string | null;
  role: MemberRole;
  joinedAt: string;
  suspendedUntil: string | null;
};

export type PanelReport = {
  reportId: string;
  targetType: "user" | "event";
  targetId: string;
  targetLabel: string | null;
  reason: string;
  details: string | null;
  status: ReportStatus;
  createdAt: string;
  reporterName: string | null;
  adminOnly: boolean;
  resolutionNote: string | null;
  resolvedAt: string | null;
};

export type HistoryEntry = {
  entryId: string;
  kind: string;
  actorName: string | null;
  targetName: string | null;
  reason: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
};

export type RemovedMember = { userId: string; displayName: string | null; reason: string; removedAt: string };

/** A role change from a role to the same role says nothing, so the history leaves it out. */
function isNoOpRoleChange(entry: HistoryEntry): boolean {
  return entry.kind === "role_change" && entry.details?.from !== undefined && entry.details.from === entry.details.to;
}

export type MySuspension = { communityId: string; communitySlug: string; communityName: string; suspendedUntil: string };

export type CommunitySettings = {
  id: string;
  name: string;
  accentKey: PaletteKey | null;
  accessMode: AccessMode;
  rules: string | null;
  trustedHostPromotion: PromotionMode;
  /** P0 gap (spec 3.5): whether this community enforces the monthly invite caps at all. */
  inviteLimitsEnabled: boolean;
};

type Row = Record<string, unknown>;

async function rpcRows(supabase: SupabaseServerClient, fn: string, args: Record<string, unknown>): Promise<Row[]> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return (data ?? []) as Row[];
}

async function rpcVoid(supabase: SupabaseServerClient, fn: string, args: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
}

export async function getPanelCounts(supabase: SupabaseServerClient, communityId: string): Promise<PanelCounts> {
  const [row] = await rpcRows(supabase, "get_panel_counts", { p_community_id: communityId });
  return {
    openReports: Number(row?.open_reports ?? 0),
    members: Number(row?.members ?? 0),
    suspended: Number(row?.suspended ?? 0),
    activeInvites: Number(row?.active_invites ?? 0),
  };
}

export async function getPanelMembers(supabase: SupabaseServerClient, communityId: string, search?: string): Promise<PanelMember[]> {
  const rows = await rpcRows(supabase, "get_panel_members", { p_community_id: communityId, p_search: search?.trim() || null });
  return rows.map((row) => ({
    userId: row.user_id as string,
    displayName: nameOrNull(row.display_name as string | null),
    role: row.role as MemberRole,
    joinedAt: row.joined_at as string,
    suspendedUntil: (row.suspended_until as string | null) ?? null,
  }));
}

export async function getReportQueue(supabase: SupabaseServerClient, communityId: string, status?: ReportStatus): Promise<PanelReport[]> {
  const rows = await rpcRows(supabase, "get_report_queue", { p_community_id: communityId, p_status: status ?? null });
  return rows.map((row) => ({
    reportId: row.report_id as string,
    targetType: row.target_type as "user" | "event",
    targetId: row.target_id as string,
    targetLabel: nameOrNull(row.target_label as string | null),
    reason: row.reason as string,
    details: (row.details as string | null) ?? null,
    status: row.status as ReportStatus,
    createdAt: row.created_at as string,
    reporterName: nameOrNull(row.reporter_name as string | null),
    adminOnly: Boolean(row.admin_only),
    resolutionNote: (row.resolution_note as string | null) ?? null,
    resolvedAt: (row.resolved_at as string | null) ?? null,
  }));
}

export async function setReportStatus(
  supabase: SupabaseServerClient,
  reportId: string,
  status: Exclude<ReportStatus, "recibido">,
  note?: string,
  upheld?: boolean,
): Promise<void> {
  await rpcVoid(supabase, "set_report_status", {
    p_report_id: reportId,
    p_status: status,
    p_note: note?.trim() || null,
    p_upheld: upheld ?? null,
  });
}

export async function getPanelHistory(supabase: SupabaseServerClient, communityId: string, limit = 20): Promise<HistoryEntry[]> {
  const rows = await rpcRows(supabase, "get_panel_history", { p_community_id: communityId, p_limit: limit });
  return rows
    .map((row) => ({
      entryId: row.entry_id as string,
      kind: row.kind as string,
      actorName: nameOrNull(row.actor_name as string | null),
      targetName: nameOrNull(row.target_name as string | null),
      reason: nameOrNull(row.reason as string | null),
      details: (row.details as Record<string, unknown> | null) ?? null,
      createdAt: row.created_at as string,
    }))
    .filter((entry) => !isNoOpRoleChange(entry));
}

export async function suspendMember(
  supabase: SupabaseServerClient,
  input: { communityId: string; targetUserId: string; days: number; reason: string },
): Promise<void> {
  await rpcVoid(supabase, "suspend_member", {
    p_community_id: input.communityId,
    p_target_user_id: input.targetUserId,
    p_days: input.days,
    p_reason: input.reason,
  });
}

export async function liftSuspension(
  supabase: SupabaseServerClient,
  input: { communityId: string; targetUserId: string; reason: string },
): Promise<void> {
  await rpcVoid(supabase, "lift_suspension", {
    p_community_id: input.communityId,
    p_target_user_id: input.targetUserId,
    p_reason: input.reason,
  });
}

export async function removeMember(
  supabase: SupabaseServerClient,
  input: { communityId: string; targetUserId: string; reason: string },
): Promise<void> {
  await rpcVoid(supabase, "remove_member", {
    p_community_id: input.communityId,
    p_target_user_id: input.targetUserId,
    p_reason: input.reason,
  });
}

export async function reinstateMember(
  supabase: SupabaseServerClient,
  input: { communityId: string; targetUserId: string; reason: string },
): Promise<void> {
  await rpcVoid(supabase, "reinstate_member", {
    p_community_id: input.communityId,
    p_target_user_id: input.targetUserId,
    p_reason: input.reason,
  });
}

export async function updateCommunitySettings(
  supabase: SupabaseServerClient,
  input: { communityId: string; name: string; accentKey: string; accessMode: AccessMode; rules: string },
): Promise<void> {
  await rpcVoid(supabase, "update_community_settings", {
    p_community_id: input.communityId,
    p_name: input.name,
    p_accent_key: input.accentKey,
    p_access_mode: input.accessMode,
    p_rules: input.rules,
  });
}

export async function getCommunitySettings(supabase: SupabaseServerClient, communityId: string): Promise<CommunitySettings | null> {
  const { data, error } = await supabase
    .from("communities")
    .select("id, name, accent_key, access_mode, rules, trusted_host_promotion, invite_limits_enabled")
    .eq("id", communityId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    id: data.id as string,
    name: data.name as string,
    accentKey: (data.accent_key as PaletteKey | null) ?? null,
    accessMode: data.access_mode as AccessMode,
    rules: (data.rules as string | null) ?? null,
    trustedHostPromotion: data.trusted_host_promotion as PromotionMode,
    inviteLimitsEnabled: Boolean(data.invite_limits_enabled),
  };
}

/** Active suspensions of the signed-in person, for the "estás suspendido" screen. */
export async function getMySuspensions(supabase: SupabaseServerClient): Promise<MySuspension[]> {
  const rows = await rpcRows(supabase, "get_my_suspensions", {});
  return rows.map((row) => ({
    communityId: row.community_id as string,
    communitySlug: row.community_slug as string,
    communityName: row.community_name as string,
    suspendedUntil: row.suspended_until as string,
  }));
}

export type MyRemoval = { communityId: string; communitySlug: string; communityName: string; removedAt: string };

/** The communities that removed the signed-in person (a removed person cannot read community_removals themselves). */
export async function getMyRemovals(supabase: SupabaseServerClient): Promise<MyRemoval[]> {
  const rows = await rpcRows(supabase, "get_my_removals", {});
  return rows.map((row) => ({
    communityId: row.community_id as string,
    communitySlug: row.community_slug as string,
    communityName: row.community_name as string,
    removedAt: row.removed_at as string,
  }));
}

/** Admin-only: people removed from the community (they cannot rejoin until reinstated). */
export async function getRemovedMembers(supabase: SupabaseServerClient, communityId: string): Promise<RemovedMember[]> {
  const rows = await rpcRows(supabase, "get_removed_members", { p_community_id: communityId });
  return rows.map((row) => ({
    userId: row.user_id as string,
    displayName: nameOrNull(row.display_name as string | null),
    reason: row.reason as string,
    removedAt: row.removed_at as string,
  }));
}

/** Ticket 026: admin-only switch between automatic and manual trusted-host promotion. */
export async function setTrustedHostPromotion(supabase: SupabaseServerClient, communityId: string, mode: PromotionMode): Promise<void> {
  await rpcVoid(supabase, "set_trusted_host_promotion", { p_community_id: communityId, p_mode: mode });
}

/** Ticket 026: admin-only on-demand review (same rules as the nightly job); returns how many were promoted. */
export async function runTrustedHostPromotion(supabase: SupabaseServerClient, communityId: string): Promise<number> {
  const { data, error } = await supabase.rpc("run_trusted_host_promotion", { p_community_id: communityId });
  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}

/** P0 gap (spec 3.5): admin-only switch for whether this community enforces the monthly invite caps at all. Faro ships with it off (supabase/seed.sql). */
export async function setInviteLimitsEnabled(supabase: SupabaseServerClient, communityId: string, enabled: boolean): Promise<void> {
  const { error } = await supabase.rpc("set_invite_limits_enabled", { p_community_id: communityId, p_enabled: enabled });
  if (error) throw new Error(error.message);
}
