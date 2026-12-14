import { redirect } from "next/navigation";
import { getPendingApprovalCount } from "@/lib/approvals/pending-count";
import Link from "next/link";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { Card } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/session-user";
import { getMemberCommunities } from "@/lib/communities/service";
import { markAllNotificationsReadAction, markNotificationReadAction } from "@/lib/notifications/actions";
import { describeNotice, formatNoticeAge, unreadLabel } from "@/lib/notifications/inbox";
import { getUnreadCount, listInbox } from "@/lib/notifications/inbox-service";
import { SubmitButton } from "@/components/ui/submit-button";
import { PendingSubmit } from "@/components/ui/pending-submit";
import { BackBar } from "@/components/ui/page-header";

// Reads the member's session and their own notices per request - never prerendered.
export const instant = false;

/**
 * /avisos (ticket 021, mockup 15): the member's own notices, newest first.
 * Only what get_inbox_notifications() returns - their own rows, minus the
 * kinds they switched off in /profile/notifications.
 *
 * Opening a notice's plan is a plain link and does NOT mark it read by
 * itself (a GET that writes would also fire on link prefetch); "marcar
 * como leído" and "marcar todos como leídos" are the two explicit writes.
 */
export default async function InboxPage() {
  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) redirect("/welcome");

  void getPendingApprovalCount(); // the tab bar's dot on "vos": ask now, not when the bar renders
  const [entries, unreadCount, communities] = await Promise.all([
    listInbox(supabase),
    getUnreadCount(),
    getMemberCommunities(supabase, user.id),
  ]);
  // Same fallback as /profile: this page has no community in its URL.
  const communitySlug = communities[0]?.slug ?? null;
  const now = new Date();

  return (
    <div className="flex flex-1 flex-col">
      <BackBar href={"/profile"} />
      <main className="flex-1 space-y-4 px-[22px] pt-2 pb-6">
        <header className="space-y-1">
          <h1 className="text-title-1 lowercase">avisos</h1>
          <p className="text-text-muted" data-testid="inbox-unread-summary">
            {unreadCount > 0 ? `tenés ${unreadLabel(unreadCount)}.` : "estás al día."}
          </p>
        </header>

        {unreadCount > 0 ? (
          <form action={markAllNotificationsReadAction}>
            <SubmitButton variant="secondary" className="w-full">
              marcar todos como leídos
            </SubmitButton>
          </form>
        ) : null}

        {entries.length === 0 ? (
          <Card>
            <p className="text-text-muted">
              todavía no tenés avisos. cuando te confirmen un lugar, cambie un plan o te inviten a uno, lo vas a ver acá.
            </p>
          </Card>
        ) : (
          <ul className="space-y-3">
            {entries.map(({ notice, event, announcementBody }) => {
              const view = describeNotice(notice, event, { announcementBody });
              const unread = notice.readAt === null;
              return (
                <li key={notice.id} data-testid="notice" data-unread={unread ? "true" : "false"}>
                  <Card className={`space-y-2 ${unread ? "border border-accent-warm/60" : "opacity-80"}`}>
                    <div className="flex items-start gap-2">
                      {unread ? (
                        <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent-warm" />
                      ) : null}
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className={`break-words ${unread ? "font-semibold text-text-primary" : "text-text-primary"}`}>
                          {view.title}
                        </p>
                        {view.detail ? <p className="text-sm break-words text-text-muted">{view.detail}</p> : null}
                        <p className="text-xs text-text-muted">
                          {unread ? "sin leer · " : ""}
                          {formatNoticeAge(notice.createdAt, now)}
                        </p>
                      </div>
                    </div>
                    {view.href || unread ? (
                      <div className="flex flex-wrap items-center gap-4 text-sm">
                        {view.href ? (
                          <Link href={view.href} className="text-highlight underline">
                            {view.linkLabel}
                          </Link>
                        ) : null}
                        {unread ? (
                          <form action={markNotificationReadAction}>
                            <input type="hidden" name="id" value={notice.id} />
                            <PendingSubmit className="text-text-muted underline">
                              marcar como leído
                            </PendingSubmit>
                          </form>
                        ) : null}
                      </div>
                    ) : null}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}

        <div className="space-y-2 text-sm">
          <Link href="/profile/notifications" className="block text-highlight underline">
            configurar avisos →
          </Link>
          <Link href="/profile" className="block text-text-muted underline">
            volver a tu perfil
          </Link>
        </div>
      </main>

      <MemberTabBar communitySlug={communitySlug} />
    </div>
  );
}
