import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { FormNotice } from "@/components/ui/form-message";
import { createClient } from "@/lib/supabase/server";
import { listMyBlocks, unblockUserAction } from "@/lib/safety/blocks";
import { SubmitButton } from "@/components/ui/submit-button";
import { BackBar } from "@/components/ui/page-header";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { getMemberCommunities } from "@/lib/communities/service";

// Reads the member's session and block list per request - never prerendered.
export const instant = false;

type BlocksPageProps = {
  searchParams: Promise<{ unblocked?: string; blocked?: string }>;
};

/**
 * /profile/blocks (ticket 010): the only place a block can be undone -
 * once someone is blocked, the events RLS policy hides their events (and
 * profile) entirely, so there's no event page left to find an "unblock"
 * button on. get_my_blocks() deliberately bypasses that same hiding for
 * the blocker's own list (see that function's comment).
 */
export default async function BlocksPage({ searchParams }: BlocksPageProps) {
  const { unblocked, blocked } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");
  const communities = await getMemberCommunities(supabase, data.user.id);

  const blocks = await listMyBlocks(supabase);

  return (
    <div className="flex flex-1 flex-col">
      <BackBar href={"/profile"} />
      <main className="flex-1 space-y-4 px-[22px] pt-2 pb-10">
        <header className="space-y-1">
          <h1 className="text-title-detail lowercase">personas bloqueadas</h1>
          <p className="text-text-tertiary">no ven tus planes ni tus rsvps, y vos no ves los suyos.</p>
        </header>

        {unblocked ? <FormNotice message="listo, desbloqueada." /> : null}
        {blocked ? <FormNotice message="listo, bloqueada." /> : null}

        {blocks.length === 0 ? (
          <EmptyState title="no bloqueaste a nadie" description="si bloqueás a alguien, deja de ver tus planes y vos los suyos." />
        ) : (
          <div className="space-y-3">
            {blocks.map((block) => (
              <Card key={block.userId} className="flex items-center justify-between gap-4">
                <p className="text-secondary text-text-primary">{block.firstName || "sin nombre"}</p>
                <form action={unblockUserAction}>
                  <input type="hidden" name="user_id" value={block.userId} />
                  <SubmitButton variant="secondary">
                    desbloquear
                  </SubmitButton>
                </form>
              </Card>
            ))}
          </div>
        )}

        <Link href="/profile" className="block text-secondary text-text-secondary underline">
          volver a tu perfil
        </Link>
      </main>
      <MemberTabBar active="perfil" communitySlug={communities[0]?.slug ?? null} />
    </div>
  );
}
