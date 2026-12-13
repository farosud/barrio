import type { createClient } from "@/lib/supabase/server";
import {
  isJoinOutcome,
  isRequestOutcome,
  type JoinOutcome,
  type JoinDecision,
  type RequestOutcome,
} from "./join-validation";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type CommunityLanding = {
  communityId: string;
  name: string;
  slug: string;
  accessMode: "public" | "request" | "invite_only";
  accentKey: string | null;
  coverKey: string | null;
  rules: string | null;
  joinQuestion: string | null;
  isMember: boolean;
  /** The caller's latest request for this community: pending, approved or declined. */
  requestStatus: "pending" | "approved" | "declined" | null;
};

/**
 * What a signed-in non-member may see of a community (ticket 019): a public or
 * request community, or any community they already belong to. An invite-only
 * community the caller is not in comes back null, the same as an unknown slug.
 */
export async function getCommunityLanding(supabase: SupabaseServerClient, slug: string): Promise<CommunityLanding | null> {
  const { data, error } = await supabase.rpc("get_community_landing", { p_slug: slug });
  if (error || !data || data.length === 0) return null;
  const row = data[0];
  return {
    communityId: row.community_id,
    name: row.name,
    slug: row.slug,
    accessMode: row.access_mode,
    accentKey: row.accent_key,
    coverKey: row.cover_key,
    rules: row.rules,
    joinQuestion: row.join_question,
    isMember: Boolean(row.is_member),
    requestStatus: row.request_status ?? null,
  };
}

/** A member's own view of the community's stored rules (communities RLS already scopes it to members). */
export async function getCommunityRules(supabase: SupabaseServerClient, communityId: string): Promise<string | null> {
  const { data } = await supabase.from("communities").select("rules").eq("id", communityId).maybeSingle();
  return (data?.rules as string | null | undefined) ?? null;
}

export async function requestToJoin(
  supabase: SupabaseServerClient,
  slug: string,
  answer: string | null,
  note: string | null,
): Promise<RequestOutcome> {
  const { data, error } = await supabase.rpc("request_to_join", { p_slug: slug, p_answer: answer ?? undefined, p_note: note ?? undefined });
  if (error) throw new Error(error.message);
  if (!isRequestOutcome(data)) throw new Error("unexpected request_to_join outcome");
  return data;
}

export async function joinPublicCommunity(supabase: SupabaseServerClient, slug: string): Promise<JoinOutcome> {
  const { data, error } = await supabase.rpc("join_public_community", { p_slug: slug });
  if (error) throw new Error(error.message);
  const outcome = data?.[0]?.outcome;
  if (!isJoinOutcome(outcome)) throw new Error("unexpected join_public_community outcome");
  return outcome;
}

export type PendingJoinRequest = {
  requestId: string;
  displayName: string | null;
  answer: string | null;
  note: string | null;
  createdAt: string;
};

/** Pending requests for organizers and admins. The database already leaves out anyone the caller has a block with. */
export async function listJoinRequests(supabase: SupabaseServerClient, communityId: string): Promise<PendingJoinRequest[]> {
  const { data, error } = await supabase.rpc("list_join_requests", { p_community_id: communityId });
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as JoinRequestRow[]).map((row) => ({
    requestId: row.request_id,
    displayName: row.display_name,
    answer: row.answer,
    note: row.note,
    createdAt: row.created_at,
  }));
}

export async function decideJoinRequest(supabase: SupabaseServerClient, requestId: string, decision: JoinDecision): Promise<void> {
  const { error } = await supabase.rpc("decide_join_request", { p_request_id: requestId, p_decision: decision });
  if (error) throw new Error(error.message);
}

export async function setJoinQuestion(supabase: SupabaseServerClient, communityId: string, question: string | null): Promise<void> {
  const { error } = await supabase.rpc("set_join_question", { p_community_id: communityId, p_question: question ?? "" });
  if (error) throw new Error(error.message);
}

type JoinRequestRow = {
  request_id: string;
  display_name: string | null;
  answer: string | null;
  note: string | null;
  created_at: string;
};
