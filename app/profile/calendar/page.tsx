import { redirect } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { FormNotice } from "@/components/ui/form-message";
import { RotateFeedTokenButton } from "@/components/calendar/rotate-feed-token-button";
import { createClient } from "@/lib/supabase/server";
import { getCalendarFeedStatus } from "@/lib/calendar/feed-service";
import { revokeCalendarFeedTokenAction } from "@/lib/calendar/actions";
import { SubmitButton } from "@/components/ui/submit-button";
import { BackBar } from "@/components/ui/page-header";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { getMemberCommunities } from "@/lib/communities/service";

// Reads the member's session and token status per request - never prerendered.
export const instant = false;

type CalendarPageProps = {
  searchParams: Promise<{ revoked?: string }>;
};

/**
 * /profile/calendar (ticket 010): manage the private ICS feed of the
 * member's own RSVPs. The plaintext token itself is never shown here -
 * RotateFeedTokenButton shows it exactly once, right after generating it.
 */
export default async function CalendarFeedPage({ searchParams }: CalendarPageProps) {
  const { revoked } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");
  const communities = await getMemberCommunities(supabase, data.user.id);

  const status = await getCalendarFeedStatus(supabase, data.user.id);
  const active = status.hasToken && !status.revokedAt;

  return (
    <div className="flex flex-1 flex-col">
      <BackBar href={"/profile"} />
      <main className="flex-1 space-y-4 px-[22px] pt-2 pb-10">
        <header className="space-y-1">
          <h1 className="text-title-detail lowercase">tu calendario</h1>
          <p className="text-text-tertiary">
            un link privado con los planes a los que vas o quizás vayas - lo podés sumar a Google, Apple o cualquier app de
            calendario que soporte links de suscripción.
          </p>
        </header>

        {revoked ? <FormNotice message="listo, ese link dejó de funcionar." /> : null}

        <Card className="space-y-3">
          <p className="text-label">
            {active ? "tenés un link activo" : "todavía no generaste un link"}
            {active && status.createdAt ? ` desde ${new Date(status.createdAt).toLocaleDateString("es-AR")}` : ""}
          </p>
          <RotateFeedTokenButton hasExistingToken={active} />
          {active ? (
            <form action={revokeCalendarFeedTokenAction}>
              <SubmitButton variant="secondary" className="w-full">
                desactivar el link
              </SubmitButton>
            </form>
          ) : null}
        </Card>

        <Link href="/profile" className="block text-secondary text-text-secondary underline">
          volver a tu perfil
        </Link>
      </main>
      <MemberTabBar active="perfil" communitySlug={communities[0]?.slug ?? null} />
    </div>
  );
}
