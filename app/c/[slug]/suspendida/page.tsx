import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { createClient } from "@/lib/supabase/server";
import { getCommunityBySlug } from "@/lib/communities/service";

// Reads the member's session and the community's suspension per request - never prerendered.
export const instant = false;

type SuspendedCommunityPageProps = {
  params: Promise<{ slug: string }>;
};

/**
 * Ticket p0g-11: where lib/events/require-community-member.ts sends any
 * existing member (including the community's own admins, the one the
 * spec explicitly calls out) of a suspended community - a clear
 * "comunidad suspendida" screen, not a 404 or a silent empty state. Reads
 * the community directly (not via requireCommunityMember, to avoid
 * redirecting right back here) - RLS still only lets an existing member
 * see it at all, same as everywhere else.
 */
export default async function SuspendedCommunityPage({ params }: SuspendedCommunityPageProps) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    redirect("/welcome");
  }

  const community = await getCommunityBySlug(supabase, slug);
  if (!community) {
    redirect(`/c/${slug}/unirme`);
  }

  if (!community.suspendedAt) {
    redirect(`/c/${slug}`);
  }

  return (
    <AuthShell title="comunidad suspendida" subtitle={community.name}>
      <p className="text-text-primary">
        el equipo de barrio suspendió esta comunidad. no podés ver ni publicar planes acá hasta que se levante la suspensión.
      </p>
      <SignOutButton />
    </AuthShell>
  );
}
