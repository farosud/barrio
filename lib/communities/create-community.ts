import type { createClient } from "@/lib/supabase/server";
import type { PaletteKey } from "./palette";
import type { CommunityAccessMode } from "./create-community-validation";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** Calls community_slug_available() - authenticated, also false for a badly formatted or reserved slug. */
export async function checkSlugAvailable(supabase: SupabaseServerClient, slug: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("community_slug_available", { p_slug: slug });
  if (error) return false;
  return Boolean(data);
}

export type CreateCommunityInput = {
  name: string;
  slug: string;
  accentKey: PaletteKey;
  coverKey: PaletteKey;
  accessMode: CommunityAccessMode;
  rules: string | null;
  organizerInvites: number;
};

export type CreatedCommunity = {
  communityId: string;
  slug: string;
  memberInviteCode: string;
  organizerInviteCodes: string[];
};

/**
 * Calls create_community() - the one atomic write that turns the wizard's
 * five answers into a community, the creator's admin membership, one
 * member invite link and p_organizer_invites organizer invite links. A
 * duplicate slug raises an exception whose message is exactly "slug_taken"
 * (see the migration) - callers match on that to show the short es-AR
 * message instead of a generic failure.
 */
export async function createCommunity(
  supabase: SupabaseServerClient,
  input: CreateCommunityInput,
): Promise<CreatedCommunity> {
  const { data, error } = await supabase
    .rpc("create_community", {
      p_name: input.name,
      p_slug: input.slug,
      p_accent_key: input.accentKey,
      p_cover_key: input.coverKey,
      p_access_mode: input.accessMode,
      p_rules: input.rules,
      p_organizer_invites: input.organizerInvites,
    })
    .single();

  if (error || !data) throw new Error(error?.message ?? "no se pudo crear la comunidad");

  const row = data as {
    community_id: string;
    community_slug: string;
    member_invite_code: string;
    organizer_invite_codes: string[] | null;
  };

  return {
    communityId: row.community_id,
    slug: row.community_slug,
    memberInviteCode: row.member_invite_code,
    organizerInviteCodes: row.organizer_invite_codes ?? [],
  };
}

export type JoinPublicCommunityOutcome = "joined" | "not_found" | "invite_only" | "request_required";

/** Calls join_public_community() - joins as a plain member only when access_mode is 'public'; never creates a membership otherwise. */
export async function joinPublicCommunity(
  supabase: SupabaseServerClient,
  slug: string,
): Promise<JoinPublicCommunityOutcome> {
  const { data, error } = await supabase.rpc("join_public_community", { p_slug: slug }).single();
  if (error || !data) throw new Error(error?.message ?? "no se pudo unir a la comunidad");
  return (data as { outcome: JoinPublicCommunityOutcome }).outcome;
}
