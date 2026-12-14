import type { Metadata } from "next";
import Link from "next/link";
import { getPendingApprovalCount } from "@/lib/approvals/pending-count";
import { AuthShell } from "@/components/auth/auth-shell";
import { InboxBell } from "@/components/notifications/inbox-bell";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { CommunityRules } from "@/components/communities/community-rules";
import type { DayStripDay } from "@/components/feed/day-strip";
import { WeekFeed, type WeekFeedEvent } from "@/components/feed/week-feed";
import { getCommunityRules } from "@/lib/communities/join";
import { getMemberCommunities } from "@/lib/communities/service";
import { LOCATION_TYPE_LABELS } from "@/lib/events/labels";
import { parseFormatFilter } from "@/lib/feed/filters";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { listWeeklyFeedRanked, localDateKey } from "@/lib/feed/service";
import type { ScoredFeedEvent } from "@/lib/feed/types";
import { getUnreadCount } from "@/lib/notifications/inbox-service";
import { getProfilePrivate } from "@/lib/profile/service";
import { dismissSocialsNudgeAction } from "@/lib/profile/actions";
import { getMyRsvpStatuses } from "@/lib/rsvp/service";
import { missingSocialNetworks, shouldShowSocialsNudge } from "@/lib/onboarding/completion";
import { SOCIAL_NETWORKS, type SocialNetwork } from "@/lib/onboarding/social-handles";
import { formatDay, formatClock } from "@/lib/time/zone";
import { PendingSubmit } from "@/components/ui/pending-submit";

// Reads the member's session, community and the week's events per request - never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "esta semana" };

type CommunityFeedPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ format?: string; day?: string }>;
};

/** "jue 17 · 21:00 · quinta sección · 2 lugares" - the one meta line under a title. */
function metaLine(event: ScoredFeedEvent, timeZone: string): string {
  const parts = [
    formatDay(event.startAt, timeZone, { weekday: "short", day: "numeric" }).replace(",", ""),
    formatClock(event.startAt, timeZone),
  ];
  if (event.locationType !== "in_person") parts.push(LOCATION_TYPE_LABELS[event.locationType]);
  else if (event.zone) parts.push(event.zone);
  const left = Math.max(0, event.maxPeople - event.goingCount);
  parts.push(left === 0 ? "completo" : left === 1 ? "1 lugar" : left + " lugares");
  return parts.join(" · ");
}

/**
 * Ticket 008's weekly feed, laid out like mockup 04 (design-03): the
 * community pill with bell and avatar, "esta semana en {community}", a
 * 7-day strip that always fits, one format row, a hero card for the top
 * pick with a gradient cover, then compact rows (thumbnail, one meta line,
 * one reason line, "voy"). Reasons only - never a match percentage
 * (lib/feed/ranking.ts).
 */
export default async function CommunityFeedPage({ params, searchParams }: CommunityFeedPageProps) {
  const { slug } = await params;
  const { format, day } = await searchParams;
  const ctx = await requireCommunityMember(slug);
  // Everything below depends only on who the member is and which community this is, so it is all read
  // together instead of one request after another (the feed used to wait on seven in a row).
  const communitiesRequest = getMemberCommunities(ctx.supabase, ctx.userId);

  if (!ctx.emailVerified) {
    const communities = await communitiesRequest;
    return (
      <div className="flex flex-1 flex-col">
        <CommunitySwitcher communities={communities} currentSlug={slug} />
        <AuthShell title="dale, ya casi" subtitle={ctx.communityName}>
          <p className="text-text-primary">
            todavía no confirmaste tu email - podés seguir mirando, pero vas a necesitar confirmarlo para anotarte a planes o
            proponer uno.
          </p>
        </AuthShell>
      </div>
    );
  }

  // The format and day filters are applied in the browser (components/feed/week-feed.tsx), so switching
  // chips is instant. They are only read here so a deep link renders already filtered.
  const formatFilter = parseFormatFilter(format);
  const tz = ctx.communityTimeZone;

  const today = new Date();
  const weekDates = Array.from({ length: 7 }, (_, i) => new Date(today.getTime() + i * 24 * 60 * 60 * 1000));
  const weekKeys = weekDates.map((d) => localDateKey(d, tz));
  const dayFilter = day && weekKeys.includes(day) ? day : undefined;

  // Same cached read the tab bar below uses (ticket 021) - one query per request.
  void getPendingApprovalCount(); // the tab bar's dot on "vos": ask now, not when the bar renders
  // The whole week, every format, in ranked order. The browser filters it by format and day.
  const weekEventsRequest = listWeeklyFeedRanked(ctx.supabase, ctx.communityId, ctx.userId, tz);
  // The member's RSVP per plan (design-03 pills). It needs the plan ids, so it is chained on the feed read.
  const rsvpStatusesRequest = weekEventsRequest.then((week) =>
    getMyRsvpStatuses(ctx.supabase, week.map((e) => e.id), ctx.userId),
  );
  const [communities, unreadCount, profilePrivate, communityRules, weekEvents, rsvpStatuses] = await Promise.all([
    communitiesRequest,
    getUnreadCount(),
    getProfilePrivate(ctx.supabase, ctx.userId),
    getCommunityRules(ctx.supabase, ctx.communityId),
    weekEventsRequest,
    rsvpStatusesRequest,
  ]);
  const handles: Partial<Record<SocialNetwork, string | null>> = {
    x: profilePrivate?.x_handle ?? null,
    github: profilePrivate?.github_handle ?? null,
    linkedin: profilePrivate?.linkedin_handle ?? null,
  };
  const showSocialsNudge = shouldShowSocialsNudge(handles, profilePrivate?.socials_nudge_dismissed_at ?? null);
  const missingLabels = missingSocialNetworks(handles).map(
    (network) => SOCIAL_NETWORKS.find((n) => n.id === network)?.label ?? network,
  );

  const stripDays: Omit<DayStripDay, "count">[] = weekDates.map((date, i) => ({
    key: weekKeys[i],
    weekday: new Intl.DateTimeFormat("es-AR", { timeZone: tz, weekday: "short" }).format(date).replace(".", ""),
    day: new Intl.DateTimeFormat("es-AR", { timeZone: tz, day: "numeric" }).format(date),
    longLabel: new Intl.DateTimeFormat("es-AR", { timeZone: tz, weekday: "long", day: "numeric" }).format(date),
  }));

  const feedEvents: WeekFeedEvent[] = weekEvents.map((event) => ({
    id: event.id,
    type: event.type,
    title: event.title,
    startAt: event.startAt,
    locationType: event.locationType,
    goingCount: event.goingCount,
    maxPeople: event.maxPeople,
    reason: event.reason,
    meta: metaLine(event, tz),
    dayKey: localDateKey(new Date(event.startAt), tz),
  }));
  const rsvpRecord = Object.fromEntries(rsvpStatuses);

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher
        communities={communities}
        currentSlug={slug}
        trailing={
          <>
            <InboxBell unreadCount={unreadCount} />
            <Link
              href="/profile"
              aria-label="tu perfil"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#ff8a3d] to-[#c2410c] text-white focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <circle cx="12" cy="8.5" r="3.5" />
                <path d="M5 20a7 7 0 0 1 14 0" />
              </svg>
            </Link>
          </>
        }
      />
      <main className="flex-1 space-y-5 px-[22px] pt-3 pb-6">
        <h1 className="text-title-1 lowercase">esta semana en {ctx.communityName.toLowerCase()}</h1>

        <WeekFeed
          slug={slug}
          timeZone={tz}
          days={stripDays}
          events={feedEvents}
          rsvpStatuses={rsvpRecord}
          initialFormat={formatFilter}
          initialDay={dayFilter}
          nudge={
            showSocialsNudge ? (
            <div className="flex items-center gap-3 rounded-2xl border border-line bg-bg-card py-2 pr-1 pl-4">
              <p className="min-w-0 flex-1 text-[13px] leading-snug">
                <span className="font-semibold">sumá tus redes para que te conozcamos mejor</span>
                <span className="block truncate text-text-muted">falta {missingLabels.join(", ")}</span>
              </p>
              <Link
                href="/profile"
                className="inline-flex h-9 shrink-0 items-center rounded-full bg-white px-4 text-[13px] font-semibold text-bg-base focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
              >
                sumar
              </Link>
              <form action={dismissSocialsNudgeAction}>
                <input type="hidden" name="redirect_to" value={"/c/" + slug} />
                <PendingSubmit
                  aria-label="cerrar"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full text-lg text-text-muted hover:text-text-primary"
                >
                  ×
                </PendingSubmit>
              </form>
            </div>
          ) : null
          }
        />

        <CommunityRules rules={communityRules} />
      </main>

      <MemberTabBar active="semana" communitySlug={slug} />
    </div>
  );
}
