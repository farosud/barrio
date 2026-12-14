import { redirect } from "next/navigation";
import { getPendingApprovalCount } from "@/lib/approvals/pending-count";
import Link from "next/link";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { EmptyState } from "@/components/ui/empty-state";
import { BackBar } from "@/components/ui/page-header";
import { PendingSubmit } from "@/components/ui/pending-submit";
import { SubmitButton } from "@/components/ui/submit-button";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/session-user";
import { getMemberCommunities } from "@/lib/communities/service";
import { markAllNotificationsReadAction, markNotificationReadAction } from "@/lib/notifications/actions";
import { groupByDay } from "@/lib/notifications/day-groups";
import { describeNotice, formatNoticeAge, unreadLabel } from "@/lib/notifications/inbox";
import { getUnreadCount, listInbox } from "@/lib/notifications/inbox-service";
import { SectionLabel } from "@/components/ui/section-label";

// Reads the member's session and their own notices per request - never prerendered.
export const instant = false;

/**
 * /avisos (ticket 021, mockup 15): the member's own notices, newest first,
 * grouped under hoy / ayer / the day. Unread ones are lit (dot, bold, a card);
 * read ones are quiet. Only what get_inbox_notifications() returns - their
 * own rows, minus the kinds they switched off in /profile/notifications.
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
  const groups = groupByDay(entries, (entry) => entry.notice.createdAt, now);

  return (
    <div className="flex flex-1 flex-col">
      <BackBar
        href="/profile"
        right={
          <Link
            href="/profile/notifications"
            aria-label="configurar avisos"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-bg-card text-text-primary transition active:scale-95 focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none motion-reduce:transition-none"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
              <circle cx="16" cy="7" r="2" />
              <circle cx="8" cy="17" r="2" />
            </svg>
          </Link>
        }
      />
      <main className="flex-1 space-y-6 px-[22px] pt-2 pb-6">
        <header className="flex items-end justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <h1 className="text-title lowercase">avisos</h1>
            <p className="text-body text-text-secondary" data-testid="inbox-unread-summary">
              {unreadCount > 0 ? `tenés ${unreadLabel(unreadCount)}.` : "estás al día."}
            </p>
          </div>
        </header>

        {unreadCount > 0 ? (
          <form action={markAllNotificationsReadAction}>
            <SubmitButton variant="secondary" size="md" className="w-full" pendingLabel="marcando...">
              marcar todos como leídos
            </SubmitButton>
          </form>
        ) : null}

        {entries.length === 0 ? (
          <EmptyState
            title="todavía no tenés avisos"
            description="cuando te confirmen un lugar, cambie un plan o te inviten a uno, lo vas a ver acá."
            icon={
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6" />
                <path d="M10 19a2 2 0 0 0 4 0" />
              </svg>
            }
            action={
              communitySlug ? (
                <ButtonLink href={`/c/${communitySlug}`} variant="secondary" size="md">
                  ver la semana
                </ButtonLink>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-6">
            {groups.map((group) => (
              <section key={group.key} aria-label={group.label} className="space-y-3">
                <SectionLabel>{group.label}</SectionLabel>
                <ul className="space-y-2.5">
                  {group.items.map(({ notice, event, announcementBody }) => {
                    const view = describeNotice(notice, event, { announcementBody });
                    const unread = notice.readAt === null;
                    return (
                      <li
                        key={notice.id}
                        data-testid="notice"
                        data-unread={unread ? "true" : "false"}
                        className={`rounded-card p-4 ${unread ? "border border-line bg-bg-card" : "border border-transparent"}`}
                      >
                        <div className="flex items-start gap-3">
                          <span
                            aria-hidden="true"
                            className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${unread ? "bg-accent-warm" : "bg-transparent"}`}
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className={`text-row break-words ${unread ? "font-semibold text-text-primary" : "font-normal text-text-secondary"}`}>
                              {unread ? <span className="sr-only">sin leer: </span> : null}
                              {view.title}
                            </p>
                            {view.detail ? <p className="text-caption break-words text-text-tertiary">{view.detail}</p> : null}
                            <p className="text-caption text-text-tertiary">{formatNoticeAge(notice.createdAt, now)}</p>
                            {view.href || unread ? (
                              <div className="flex flex-wrap items-center gap-2 pt-2">
                                {view.href ? (
                                  <ButtonLink href={view.href} variant={unread ? "primary" : "secondary"} size="sm">
                                    {view.linkLabel}
                                  </ButtonLink>
                                ) : null}
                                {unread ? (
                                  <form action={markNotificationReadAction} className={view.href ? undefined : "-ml-4"}>
                                    <input type="hidden" name="id" value={notice.id} />
                                    <PendingSubmit className="inline-flex h-9 items-center rounded-full px-4 text-secondary text-text-secondary transition-colors hover:bg-white/5 hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none">
                                      marcar como leído
                                    </PendingSubmit>
                                  </form>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </main>

      <MemberTabBar communitySlug={communitySlug} />
    </div>
  );
}
