import type { createClient } from "@/lib/supabase/server";
import type { MemberRole } from "@/lib/policy";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type ChangeRoleInput = {
  communityId: string;
  targetUserId: string;
  newRole: MemberRole;
  reason: string;
};

export type RoleChange = {
  id: string;
  /** null once the person the change was about has deleted their account. */
  targetUserId: string | null;
  /** null for a change made by the system (automatic trusted-host promotion, ticket 026) or by someone who has since deleted their account. */
  actorUserId: string | null;
  oldRole: MemberRole;
  newRole: MemberRole;
  reason: string;
  createdAt: string;
};

/**
 * Calls supabase/migrations/20261212230001_005_role_changes.sql's
 * change_member_role(), which enforces every rule (who may call it, roles
 * below admin only, no self-change, no demoting the last admin, reason
 * required) and logs the change - see lib/policy/role-change.ts for the
 * same rules mirrored in pure TypeScript.
 */
export async function changeMemberRole(supabase: SupabaseServerClient, input: ChangeRoleInput): Promise<void> {
  const { error } = await supabase.rpc("change_member_role", {
    p_community_id: input.communityId,
    p_target_user_id: input.targetUserId,
    p_new_role: input.newRole,
    p_reason: input.reason,
  });
  if (error) throw new Error(error.message);
}

type RoleChangeRow = {
  id: string;
  target_user_id: string | null;
  actor_user_id: string | null;
  old_role: MemberRole;
  new_role: MemberRole;
  reason: string;
  created_at: string;
};

/** The role_changes log for a community, visible under RLS to organizers/admins only. */
export async function listRoleChanges(supabase: SupabaseServerClient, communityId: string): Promise<RoleChange[]> {
  const { data, error } = await supabase
    .from("role_changes")
    .select("id, target_user_id, actor_user_id, old_role, new_role, reason, created_at")
    .eq("community_id", communityId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);

  return ((data ?? []) as RoleChangeRow[]).map((row) => ({
    id: row.id,
    targetUserId: row.target_user_id,
    actorUserId: row.actor_user_id,
    oldRole: row.old_role,
    newRole: row.new_role,
    reason: row.reason,
    createdAt: row.created_at,
  }));
}
