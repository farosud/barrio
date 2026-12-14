import type { createClient } from "@/lib/supabase/server";
import type { InviteQuota } from "@/lib/policy";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type Invite = {
  id: string;
  communityId: string;
  code: string;
  maxUses: number | null;
  useCount: number;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  /** Null once the person who made the link has deleted their account. */
  createdBy: string | null;
  /** The wave this link is attached to (ticket 018), or null. */
  waveId: string | null;
};

type InviteRow = {
  id: string;
  community_id: string;
  code: string;
  max_uses: number | null;
  use_count: number;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
  created_by: string | null;
  wave_id?: string | null;
};

function mapInvite(row: InviteRow): Invite {
  return {
    id: row.id,
    communityId: row.community_id,
    code: row.code,
    maxUses: row.max_uses,
    useCount: row.use_count,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
    createdBy: row.created_by,
    waveId: row.wave_id ?? null,
  };
}

export type CreateInviteInput = {
  communityId: string;
  maxUses?: number | null;
  expiresAt?: string | null;
};

/** Calls create_invite() - any member of the community may create their own link (see the 005 invite migration for the decision). */
export async function createInvite(supabase: SupabaseServerClient, input: CreateInviteInput): Promise<Invite> {
  const { data, error } = await supabase
    .rpc("create_invite", {
      p_community_id: input.communityId,
      p_max_uses: input.maxUses ?? null,
      p_expires_at: input.expiresAt ?? null,
    })
    .single();
  if (error || !data) throw new Error(error?.message ?? "no se pudo crear la invitación");
  return mapInvite(data as InviteRow);
}

/** Calls revoke_invite() - the invite's own creator, or an organizer/admin of its community. */
export async function revokeInvite(supabase: SupabaseServerClient, inviteId: string): Promise<Invite> {
  const { data, error } = await supabase.rpc("revoke_invite", { p_invite_id: inviteId }).single();
  if (error || !data) throw new Error(error?.message ?? "no se pudo revocar la invitación");
  return mapInvite(data as InviteRow);
}

/** Calls rotate_invite_link() - revokes the old code and returns a fresh one with the same limits; existing members keep their membership either way. */
export async function rotateInviteLink(supabase: SupabaseServerClient, inviteId: string): Promise<Invite> {
  const { data, error } = await supabase.rpc("rotate_invite_link", { p_invite_id: inviteId }).single();
  if (error || !data) throw new Error(error?.message ?? "no se pudo rotar el link");
  return mapInvite(data as InviteRow);
}

/** Invites in a community visible to the caller under RLS: their own, or every one if they're an organizer/admin. */
export async function listInvites(supabase: SupabaseServerClient, communityId: string): Promise<Invite[]> {
  const { data, error } = await supabase
    .from("invites")
    .select("id, community_id, code, max_uses, use_count, expires_at, revoked_at, created_at, created_by, wave_id")
    .eq("community_id", communityId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as InviteRow[]).map(mapInvite);
}

export function inviteUrl(origin: string, code: string): string {
  return `${origin}/invite/${code}`;
}

export type InviteStatus = "active" | "expired" | "maxed_out" | "revoked";

export function inviteStatus(invite: Invite, now: Date = new Date()): InviteStatus {
  if (invite.revokedAt) return "revoked";
  if (invite.expiresAt && new Date(invite.expiresAt) < now) return "expired";
  if (invite.maxUses !== null && invite.useCount >= invite.maxUses) return "maxed_out";
  return "active";
}

const STATUS_LABELS: Record<InviteStatus, string> = {
  active: "activo",
  expired: "vencido",
  maxed_out: "usado al máximo",
  revoked: "revocado",
};

export function inviteStatusLabel(invite: Invite, now: Date = new Date()): string {
  const status = inviteStatus(invite, now);
  const usage = invite.maxUses !== null ? ` · ${invite.useCount}/${invite.maxUses} usos` : "";
  return `${STATUS_LABELS[status]}${usage}`;
}

/**
 * P0 gap (spec 3.5): the signed-in member's own invite quota for this
 * calendar month - "te quedan N invitaciones este mes" on their own
 * invites page. Calls get_monthly_invite_quota() (ticket p0g-11's
 * migration), which does the counting in the community's own time zone
 * and already applies the community's invite_limits_enabled toggle, so
 * this is a thin read, not a policy decision.
 */
export async function getMonthlyInviteQuota(supabase: SupabaseServerClient, communityId: string): Promise<InviteQuota> {
  const { data, error } = await supabase.rpc("get_monthly_invite_quota", { p_community_id: communityId }).single();
  if (error || !data) throw new Error(error?.message ?? "no pudimos calcular tu límite de invitaciones");
  const row = data as { enabled: boolean; monthly_limit: number | null; used: number; remaining: number | null };
  return {
    enabled: row.enabled,
    monthlyLimit: row.monthly_limit,
    used: row.used,
    remaining: row.remaining,
  };
}
