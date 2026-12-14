import { headers } from "next/headers";
import { PanelShell } from "@/components/panel/panel-shell";
import { CopyButton } from "@/components/invites/copy-button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { requirePanelAccess } from "@/lib/panel/access";
import { revokePanelInviteAction, rotatePanelInviteAction } from "@/lib/panel/actions";
import { formatPanelDate } from "@/lib/panel/format";
import { memberLabelWithId } from "@/lib/profile/labels";
import { getPanelMembers } from "@/lib/panel/service";
import { inviteStatus, inviteStatusLabel, inviteUrl, listInvites } from "@/lib/invites/service";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads the member's session and the community's invites per request - never prerendered.
export const instant = false;

type InvitesPanelPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
};

/**
 * Ticket 023: every invite link of the community with who made it, its use
 * count and status, and revoke / rotate (the ticket 005 functions; an
 * organizer or admin may act on anyone's link). Revoking or rotating never
 * removes people who already joined.
 */
export default async function PanelInvitesPage({ params, searchParams }: InvitesPanelPageProps) {
  const { slug } = await params;
  const { ok, error } = await searchParams;
  const ctx = await requirePanelAccess(slug);
  const [invites, members] = await Promise.all([
    listInvites(ctx.supabase, ctx.communityId),
    getPanelMembers(ctx.supabase, ctx.communityId, undefined),
  ]);
  const nameById = new Map(members.map((m) => [m.userId, memberLabelWithId(m.displayName, m.userId)]));
  const origin = (await headers()).get("origin") ?? "http://127.0.0.1:3000";
  const now = new Date();

  return (
    <PanelShell ctx={ctx} active="invitaciones" title="invitaciones" ok={ok} error={error}>
      {invites.length === 0 ? <EmptyState title="todavía no hay links" description="los links que se creen para sumar gente aparecen acá, con quién los hizo y cuánto se usaron." /> : null}
      <div className="space-y-3">
        {invites.map((invite) => {
          const status = inviteStatus(invite, now);
          return (
            <Card key={invite.id} className="space-y-2" data-testid="invite-card">
              <p className="font-mono text-body break-all text-text-primary">{invite.code}</p>
              <p className="text-body text-text-secondary">{inviteStatusLabel(invite, now)}</p>
              <p className="text-caption text-text-tertiary">
                de {(invite.createdBy ? nameById.get(invite.createdBy) : null) ?? "alguien que ya no está"} · {formatPanelDate(invite.createdAt, ctx.communityTimeZone)}
              </p>
              {status !== "revoked" ? (
                <div className="space-y-2">
                  <CopyButton value={inviteUrl(origin, invite.code)} />
                  <div className="grid grid-cols-2 gap-2">
                    <form action={rotatePanelInviteAction}>
                      <input type="hidden" name="slug" value={slug} />
                      <input type="hidden" name="invite_id" value={invite.id} />
                      <SubmitButton variant="secondary" className="w-full">
                        rotar link
                      </SubmitButton>
                    </form>
                    <form action={revokePanelInviteAction}>
                      <input type="hidden" name="slug" value={slug} />
                      <input type="hidden" name="invite_id" value={invite.id} />
                      <SubmitButton variant="secondary" className="w-full">
                        revocar
                      </SubmitButton>
                    </form>
                  </div>
                </div>
              ) : null}
            </Card>
          );
        })}
      </div>
    </PanelShell>
  );
}
