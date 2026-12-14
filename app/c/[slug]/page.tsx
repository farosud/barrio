import type { Metadata } from "next";
import Link from "next/link";
import { getPendingApprovalCount } from "@/lib/approvals/pending-count";
import { AuthShell } from "@/components/auth/auth-shell";
import { InboxBell } from "@/components/notifications/inbox-bell";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { CHIP_BASE, CHIP_SELECTED, CHIP_UNSELECTED } from "@/components/ui/chip";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { CommunityRules } from "@/components/communities/community-rules";
import { DayStrip, type DayStripDay } from "@/components/feed/day-strip";
import { RsvpPill } from "@/components/feed/rsvp-pill";
import { getCommunityRules } from "@/lib/communities/join";
import { getMemberCommunities } from "@/lib/communities/service";
import { EVENT_COVER_GRADIENTS, heroCoverBackground } from "@/lib/events/cover-style";
import { EVENT_TYPE_LABELS, LOCATION_TYPE_LABELS } from "@/lib/events/labels";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { listWeeklyFeed, localDateKey, type FormatFilter } from "@/lib/feed/service";
import type { ScoredFeedEvent } from "@/lib/feed/types";
import { getUnreadCount } from "@/lib/notifications/inbox-service";
import { getProfilePrivate } from "@/lib/profile/service";
import { dismissSocialsNudgeAction } from "@/lib/profile/actions";
import { getMyRsvpStatuses } from "@/lib/rsvp/service";
import { missingSocialNetworks, shouldShowSocialsNudge } from "@/lib/onboarding/completion";
import { SOCIAL_NETWORKS, type SocialNetwork } from "@/lib/onboarding/social-handles";
import { formatDay, formatClock } from "@/lib/time/zone";
import { PendingSubmit } from "@/components/ui/pending-submit";
import { LocalTimeHint } from "@/components/ui/local-time-hint";

// Reads the member's session, community and the week's events per request - never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "esta semana" };

type CommunityFeedPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ format?: string; day?: string }>;
};

const FORMAT_FILTERS: { value: FormatFilter; label: string }[] = [
  { value: "todos", label: "todos" },
  { value: "presencial", label: "presencial" },
  { value: "online", label: "online" },
];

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

  const formatFilter: FormatFilter = format === "presencial" || format === "online" ? format : "todos";
  const tz = ctx.communityTimeZone;

  const today = new Date();
  const weekDates = Array.from({ length: 7 }, (_, i) => new Date(today.getTime() + i * 24 * 60 * 60 * 1000));
  const weekKeys = weekDates.map((d) => localDateKey(d, tz));
  const dayFilter = day && weekKeys.includes(day) ? day : undefined;

  // Same cached read the tab bar below uses (ticket 021) - one query per request.
  void getPendingApprovalCount(); // the tab bar's dot on "vos": ask now, not when the bar renders
  const weekEventsRequest = listWeeklyFeed(ctx.supabase, ctx.communityId, ctx.userId, tz, { format: formatFilter });
  // The member's RSVP per plan shown (design-03 pills). It needs the plan ids, so it is chained on the feed read.
  const rsvpStatusesRequest = weekEventsRequest.then((week) => {
    const shown = dayFilter ? week.filter((e) => localDateKey(new Date(e.startAt), tz) === dayFilter) : week;
    return getMyRsvpStatuses(ctx.supabase, shown.map((e) => e.id), ctx.userId);
  });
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

  // The whole week once (ranked), so the strip can show a dot per plan on every day; the day filter narrows it here.
  const events = dayFilter ? weekEvents.filter((e) => localDateKey(new Date(e.startAt), tz) === dayFilter) : weekEvents;
  const countByDay = new Map<string, number>();
  for (const e of weekEvents) {
    const key = localDateKey(new Date(e.startAt), tz);
    countByDay.set(key, (countByDay.get(key) ?? 0) + 1);
  }
  const stripDays: DayStripDay[] = weekDates.map((date, i) => ({
    key: weekKeys[i],
    weekday: new Intl.DateTimeFormat("es-AR", { timeZone: tz, weekday: "short" }).format(date).replace(".", ""),
    day: new Intl.DateTimeFormat("es-AR", { timeZone: tz, day: "numeric" }).format(date),
    longLabel: new Intl.DateTimeFormat("es-AR", { timeZone: tz, weekday: "long", day: "numeric" }).format(date),
    count: countByDay.get(weekKeys[i]) ?? 0,
  }));

  const [hero, ...rest] = events;

  function hrefFor(next: { format?: FormatFilter; day?: string | null }) {
    const params = new URLSearchParams();
    const f = next.format ?? formatFilter;
    const d = next.day === null ? undefined : (next.day ?? dayFilter);
    if (f !== "todos") params.set("format", f);
    if (d) params.set("day", d);
    const qs = params.toString();
    return "/c/" + slug + (qs ? "?" + qs : "");
  }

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
        <h1 className="text-title lowercase">esta semana en {ctx.communityName.toLowerCase()}</h1>

        <DayStrip days={stripDays} selected={dayFilter} hrefFor={(key) => hrefFor({ day: key ?? null })} />

        <nav aria-label="formato" className="flex gap-2">
          {FORMAT_FILTERS.map((f) => (
            <Link
              key={f.value}
              href={hrefFor({ format: f.value })}
              aria-current={formatFilter === f.value ? "true" : undefined}
              className={CHIP_BASE + " " + (formatFilter === f.value ? CHIP_SELECTED : CHIP_UNSELECTED)}
            >
              {f.label}
            </Link>
          ))}
        </nav>

        {events.length === 0 ? (
          <div className="space-y-3 rounded-card border border-dashed border-line-strong px-5 py-8 text-center">
            <p className="text-text-secondary">{dayFilter ? "no hay planes ese día todavía." : "no hay planes esta semana todavía."}</p>
            <Link href={"/c/" + slug + "/propose"} className="text-label text-highlight">
              proponé uno →
            </Link>
          </div>
        ) : (
          <>
            {hero ? (
              <article
                data-testid="feed-hero"
                className="relative isolate overflow-hidden rounded-hero shadow-float"
                style={{ background: heroCoverBackground(hero.type) }}
              >
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-t from-black/55 via-transparent via-60% to-transparent" />
                <div className="absolute top-4 left-4 flex gap-2">
                  <span className="rounded-full bg-black/45 px-3 py-1.5 text-caption text-white backdrop-blur">para vos</span>
                  {hero.locationType !== "in_person" ? (
                    <span className="rounded-full bg-black/45 px-3 py-1.5 text-caption text-white backdrop-blur">
                      {LOCATION_TYPE_LABELS[hero.locationType]}
                    </span>
                  ) : null}
                </div>
                <Link
                  href={"/c/" + slug + "/events/" + hero.id}
                  className="block space-y-1.5 px-5 pt-[112px] pb-4 after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
                >
                  <p className="text-caption text-white/90">{EVENT_TYPE_LABELS[hero.type]}</p>
                  <h2 className="text-title-detail text-white">{hero.title}</h2>
                  <p className="text-secondary font-medium text-white/90">{metaLine(hero, tz)}</p>
                  <LocalTimeHint startAt={hero.startAt} communityTimeZone={tz} />
                </Link>
                {/* The reason line opens "por qué te lo mostramos" (/por-que); it sits above the card-wide link. */}
                <div className="relative z-10 flex min-h-11 items-center px-5 pr-32 pb-4 -mt-3">
                  <Link
                    href={"/c/" + slug + "/events/" + hero.id + "/por-que"}
                    className="text-caption text-accent-reason underline decoration-accent-reason/40 underline-offset-4 focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
                  >
                    <span className="sr-only">por qué te lo mostramos: </span>
                    {hero.reason}
                  </Link>
                </div>
                <div className="absolute right-4 bottom-4 z-10">
                  <RsvpPill
                    variant="hero"
                    eventId={hero.id}
                    eventTitle={hero.title}
                    href={"/c/" + slug + "/events/" + hero.id}
                    initialStatus={rsvpStatuses.get(hero.id) ?? null}
                    isFull={hero.goingCount >= hero.maxPeople}
                  />
                </div>
              </article>
            ) : null}

        {showSocialsNudge ? (
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-bg-card py-2 pr-1 pl-4">
            <p className="min-w-0 flex-1 text-caption">
              <span className="font-semibold">sumá tus redes para que te conozcamos mejor</span>
              <span className="block truncate text-text-tertiary">falta {missingLabels.join(", ")}</span>
            </p>
            <Link
              href="/profile"
              className="inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-button-sm text-accent-reason hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
            >
              sumar
            </Link>
            <form action={dismissSocialsNudgeAction}>
              <input type="hidden" name="redirect_to" value={"/c/" + slug} />
              <PendingSubmit
                aria-label="cerrar"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-heading text-text-tertiary hover:text-text-primary"
              >
                ×
              </PendingSubmit>
            </form>
          </div>
        ) : null}

            {rest.length > 0 ? (
              <ul className="divide-y divide-line">
                {rest.map((event) => (
                  <li key={event.id} data-testid="feed-row" className="relative flex items-center gap-3.5 py-3.5">
                    <span
                      aria-hidden="true"
                      className="h-14 w-14 shrink-0 rounded-[18px]"
                      style={{ background: EVENT_COVER_GRADIENTS[event.type] }}
                    />
                    <Link
                      href={"/c/" + slug + "/events/" + event.id}
                      className="min-w-0 flex-1 after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
                    >
                      <p className="line-clamp-2 text-heading">{event.title}</p>
                      <p className="truncate text-caption text-text-tertiary">{metaLine(event, tz)}</p>
                      <p className="truncate text-caption text-accent-reason">{event.reason}</p>
                    </Link>
                    <div className="relative z-10">
                      <RsvpPill
                        eventId={event.id}
                        eventTitle={event.title}
                        href={"/c/" + slug + "/events/" + event.id}
                        initialStatus={rsvpStatuses.get(event.id) ?? null}
                        isFull={event.goingCount >= event.maxPeople}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        )}

        <CommunityRules rules={communityRules} />
      </main>

      <MemberTabBar active="semana" communitySlug={slug} />
    </div>
  );
}
