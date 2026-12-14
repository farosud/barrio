import { notFound, redirect } from "next/navigation";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { Chip } from "@/components/ui/chip";
import { FormNotice, FormError } from "@/components/ui/form-message";
import { BlockConfirm } from "@/components/safety/block-confirm";
import { ReportPersonForm } from "@/components/safety/report-person-form";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { memberLabel } from "@/lib/profile/labels";

// Reads the member's session and the target member's (RLS-gated) profile per request - never prerendered.
export const instant = false;

type MemberProfilePageProps = {
  params: Promise<{ slug: string; userId: string }>;
  searchParams: Promise<{ reported_user?: string; blocked?: string; error?: string }>;
};

/**
 * A minimal public-within-community profile (ticket 016: "report a person
 * from more places than the host line: attendee list and profile"). There
 * was no per-member profile page before this ticket - attendee-list rows
 * (ticket 014) link here. Reads go through `profiles`' own RLS policy
 * (shared community, not blocked) rather than any new query - a blocked
 * or foreign-community target simply 404s, same as a non-existent one,
 * so this never leaks who exists versus who's just hidden.
 */
export default async function MemberProfilePage({ params, searchParams }: MemberProfilePageProps) {
  const { slug, userId: targetUserId } = await params;
  const { reported_user: reportedUser, blocked, error } = await searchParams;
  const ctx = await requireCommunityMember(slug);

  if (targetUserId === ctx.userId) {
    redirect("/profile");
  }

  const { data: profileRow } = await ctx.supabase
    .from("profiles")
    .select("display_name, bio, interests")
    .eq("user_id", targetUserId)
    .maybeSingle();

  // Blocking someone from this very page immediately hides their profile
  // from the blocker too (profiles' own RLS, ticket 002/010) - this is
  // the one request that must still render the "listo, bloqueada."
  // confirmation instead of 404ing on the person who was just blocked.
  if (!profileRow && !blocked) {
    notFound();
  }

  const redirectTo = `/c/${slug}/members/${targetUserId}`;

  return (
    <div className="flex flex-1 flex-col">
      <main className="flex-1 space-y-4 px-5 pt-10 pb-10">
        <header className="space-y-1">
          <p className="font-mono text-xs tracking-widest text-text-muted uppercase">miembro de {ctx.communityName}</p>
          <h1 className="text-2xl font-semibold tracking-tight lowercase">
            {profileRow ? memberLabel(profileRow.display_name) : "bloqueada"}
          </h1>
        </header>

        {profileRow?.bio ? <p className="text-text-primary">{profileRow.bio}</p> : null}

        {profileRow && (profileRow.interests ?? []).length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {(profileRow.interests as string[]).map((interest) => (
              <Chip key={interest}>{interest}</Chip>
            ))}
          </div>
        ) : null}

        {reportedUser ? <FormNotice message="gracias, lo revisamos." /> : null}
        {blocked ? <FormNotice message="listo, bloqueada. no va a ver tus planes ni rsvps, y vos no vas a ver los suyos." /> : null}
        {error ? <FormError message="no pudimos completar esa acción. probá de nuevo." /> : null}

        {profileRow ? (
          <>
            <ReportPersonForm targetUserId={targetUserId} communityId={ctx.communityId} redirectTo={redirectTo} />
            <BlockConfirm userId={targetUserId} redirectTo={redirectTo} />
          </>
        ) : null}
      </main>

      <MemberTabBar communitySlug={slug} />
    </div>
  );
}
