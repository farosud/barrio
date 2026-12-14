import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { CopyButton } from "@/components/invites/copy-button";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { Card } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/session-user";
import { getCommunityBySlug, getMemberCommunities } from "@/lib/communities/service";
import { createInviteAction, revokeInviteAction, rotateInviteAction } from "@/lib/invites/actions";
import { getMonthlyInviteQuota, inviteStatus, inviteStatusLabel, inviteUrl, listInvites } from "@/lib/invites/service";
import { inviteQuotaMessage } from "@/lib/policy";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads the member's session, community and invites per request - never prerendered.
export const instant = false;

type InvitesPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ error?: string }>;
};

// Ticket 005: any member can get their own invite link; the same screen
// shows every invite in the community to an organizer/admin (RLS already
// scopes the list - see lib/invites/service.ts and the 005 invite
// migration). Revoke/rotate are offered on every row shown here, since by
// construction the viewer can only see a row they're allowed to act on
// (their own, or any if they manage the community).
export default async function InvitesPage({ params, searchParams }: InvitesPageProps) {
  const { slug } = await params;
  const { error } = await searchParams;

  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) redirect("/welcome");

  const community = await getCommunityBySlug(supabase, slug);
  if (!community) redirect("/onboarding");

  const [communities, invites, quota] = await Promise.all([
    getMemberCommunities(supabase),
    listInvites(supabase, community.id),
    getMonthlyInviteQuota(supabase, community.id),
  ]);

  const h = await headers();
  const origin = h.get("origin") ?? "http://127.0.0.1:3000";
  const now = new Date();

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} currentSlug={slug} />
      <main className="flex-1 space-y-4 px-5 pt-2 pb-10">
        <header className="space-y-1">
          <p className="font-mono text-xs tracking-widest text-text-muted uppercase">barrio</p>
          <h1 className="text-2xl font-semibold tracking-tight lowercase">invitaciones a {community.name}</h1>
          <p className="text-text-muted">compartí tu link para sumar gente a {community.name}.</p>
        </header>

        {error ? (
          <p role="alert" className="rounded-xl bg-warning-surface px-3 py-2 text-sm text-warning">
            no pudimos completar esa acción. probá de nuevo.
          </p>
        ) : null}

        <p data-testid="invite-quota" className="text-sm text-text-muted">
          {inviteQuotaMessage(quota)}
        </p>

        <form action={createInviteAction}>
          <input type="hidden" name="slug" value={slug} />
          <SubmitButton variant="primary" className="w-full">
            generar un link nuevo
          </SubmitButton>
        </form>

        <div className="space-y-3">
          {invites.length === 0 ? (
            <p className="text-text-muted">todavía no generaste ninguna invitación.</p>
          ) : null}
          {invites.map((invite) => {
            const status = inviteStatus(invite, now);
            return (
              <Card key={invite.id} className="space-y-2">
                <p className="font-mono text-sm text-text-primary">{invite.code}</p>
                <p className="text-sm text-text-muted">
                  {inviteStatusLabel(invite, now)}
                  {invite.waveId ? " · de una tanda" : ""}
                </p>
                <CopyButton value={inviteUrl(origin, invite.code)} />
                {status !== "revoked" ? (
                  <div className="flex gap-2">
                    <form action={rotateInviteAction}>
                      <input type="hidden" name="slug" value={slug} />
                      <input type="hidden" name="invite_id" value={invite.id} />
                      <SubmitButton variant="secondary">
                        rotar link
                      </SubmitButton>
                    </form>
                    <form action={revokeInviteAction}>
                      <input type="hidden" name="slug" value={slug} />
                      <input type="hidden" name="invite_id" value={invite.id} />
                      <SubmitButton variant="secondary">
                        revocar
                      </SubmitButton>
                    </form>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      </main>

      <MemberTabBar communitySlug={slug} />
    </div>
  );
}
