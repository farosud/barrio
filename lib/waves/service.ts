import type { createClient } from "@/lib/supabase/server";
import { isWaitOutcome, type WaitOutcome, type WaveStatus } from "./validation";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type Wave = {
  id: string;
  communityId: string;
  name: string;
  cohortTag: string;
  size: number;
  opensAt: string | null;
  status: WaveStatus;
  openedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  /** People who joined through this wave so far. */
  joined: number;
};

type WaveRow = {
  id: string;
  community_id: string;
  name: string;
  cohort_tag: string;
  size: number;
  opens_at: string | null;
  status: WaveStatus;
  opened_at: string | null;
  closed_at: string | null;
  created_at: string;
};

function mapWave(row: WaveRow, joined: number): Wave {
  return {
    id: row.id,
    communityId: row.community_id,
    name: row.name,
    cohortTag: row.cohort_tag,
    size: row.size,
    opensAt: row.opens_at,
    status: row.status,
    openedAt: row.opened_at,
    closedAt: row.closed_at,
    createdAt: row.created_at,
    joined,
  };
}

/** The community's waves, newest first, as an organizer or admin reads them (RLS hides them from everyone else). */
export async function listWaves(supabase: SupabaseServerClient, communityId: string): Promise<Wave[]> {
  const [waves, members] = await Promise.all([
    supabase
      .from("waves")
      .select("id, community_id, name, cohort_tag, size, opens_at, status, opened_at, closed_at, created_at")
      .eq("community_id", communityId)
      .order("created_at", { ascending: false }),
    supabase.from("wave_members").select("wave_id").eq("community_id", communityId),
  ]);
  if (waves.error) throw new Error(waves.error.message);
  if (members.error) throw new Error(members.error.message);

  const joinedByWave = new Map<string, number>();
  for (const member of members.data ?? []) {
    joinedByWave.set(member.wave_id, (joinedByWave.get(member.wave_id) ?? 0) + 1);
  }
  return ((waves.data ?? []) as WaveRow[]).map((row) => mapWave(row, joinedByWave.get(row.id) ?? 0));
}

export type CreateWaveArgs = { communityId: string; name: string; cohortTag: string; size: number; opensAt: string | null };

/** Calls create_wave(): admin only; the database enforces every limit and answers in es-AR. */
export async function createWave(supabase: SupabaseServerClient, args: CreateWaveArgs): Promise<void> {
  const { error } = await supabase.rpc("create_wave", {
    p_community_id: args.communityId,
    p_name: args.name,
    p_cohort_tag: args.cohortTag,
    p_size: args.size,
    p_opens_at: args.opensAt ?? undefined,
  });
  if (error) throw new Error(error.message);
}

export async function rescheduleWave(supabase: SupabaseServerClient, waveId: string, opensAt: string | null): Promise<void> {
  const { error } = await supabase.rpc("reschedule_wave", { p_wave_id: waveId, p_opens_at: opensAt ?? undefined });
  if (error) throw new Error(error.message);
}

export async function openWave(supabase: SupabaseServerClient, waveId: string): Promise<void> {
  const { error } = await supabase.rpc("open_wave", { p_wave_id: waveId });
  if (error) throw new Error(error.message);
}

export async function closeWave(supabase: SupabaseServerClient, waveId: string): Promise<void> {
  const { error } = await supabase.rpc("close_wave", { p_wave_id: waveId });
  if (error) throw new Error(error.message);
}

export async function createWaveInvite(supabase: SupabaseServerClient, waveId: string): Promise<void> {
  const { error } = await supabase.rpc("create_wave_invite", { p_wave_id: waveId });
  if (error) throw new Error(error.message);
}

export async function attachInviteToWave(supabase: SupabaseServerClient, inviteId: string, waveId: string): Promise<void> {
  const { error } = await supabase.rpc("attach_invite_to_wave", { p_invite_id: inviteId, p_wave_id: waveId });
  if (error) throw new Error(error.message);
}

/** Calls wait_for_wave(): "avisame cuando abra" for the signed-in person holding a link to a wave that has not opened. */
export async function waitForWave(supabase: SupabaseServerClient, inviteCode: string): Promise<WaitOutcome> {
  const { data, error } = await supabase.rpc("wait_for_wave", { p_invite_code: inviteCode });
  if (error || !isWaitOutcome(data)) throw new Error(error?.message ?? "no se pudo anotar la espera");
  return data;
}
