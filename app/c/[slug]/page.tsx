import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { InboxBell } from "@/components/notifications/inbox-bell";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { FrostedCard } from "@/components/ui/frosted-card";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { CommunityRules } from "@/components/communities/community-rules";
import { getCommunityRules } from "@/lib/communities/join";
import { getMemberCommunities } from "@/lib/communities/service";
import { canApprove } from "@/lib/policy";
import { EVENT_TYPE_LABELS, LOCATION_TYPE_LABELS } from "@/lib/events/labels";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { listWeeklyFeed, localDateKey, type FormatFilter } from "@/lib/feed/service";
import { canOpenPanel } from "@/lib/policy";
import { getUnreadCount } from "@/lib/notifications/inbox-service";
import { getProfilePrivate } from "@/lib/profile/service";
import { dismissSocialsNudgeAction } from "@/lib/profile/actions";
import { missingSocialNetworks, shouldShowSocialsNudge } from "@/lib/onboarding/completion";
import { SOCIAL_NETWORKS, type SocialNetwork } from "@/lib/onboarding/social-handles";
import { formatDay, formatClock } from "@/lib/time/zone";
import { PendingSubmit } from "@/components/ui/pending-submit";
import { LocalTimeHint } from "@/components/ui/local-time-hint";

// Reads the member's session, community and the week's events per request - never prerendered.
export const instant = false;

type CommunityFeedPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ format?: string; day?: string }>;
};

const FORMAT_FILTERS: { value: FormatFilter; label: string }[] = [
  { value: "todos", label: "todos" },
  { value: "presencial", label: "presencial" },
  { value: "online", label: "online" },
];

function dayChipLabel(date: Date, timeZone: string): string {
  const weekday = new Intl.DateTimeFormat("es-AR", { timeZone, weekday: "short" }).format(date);
  const day = new Intl.DateTimeFormat("es-AR", { timeZone, day: "numeric" }).format(date);
  return `${weekday} ${day}`;
}

/**
 * Ticket 008's weekly feed (mockup 04): "esta semana en {community}", a day
 * strip for the next 7 days, a hero pick, and the ranked list with a
 * reason line and no match percentage anywhere (lib/feed/ranking.ts).
 * Replaces ticket 005's placeholder - this is now "the app" a verified,
 * onboarded member lands on (see app/page.tsx).
 */
export default async function CommunityFeedPage({ params, searchParams }: CommunityFeedPageProps) {
  const { slug } = await params;
  const { format, day } = await searchParams;
  const ctx = await requireCommunityMember(slug);
  // Everything below depends only on who the member is and which community this is, so it is all read
  // together instead of one request after another (the feed used to wait on seven in a row).
  const communitiesRequest = getMemberCommunities(ctx.supabase);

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

  const today = new Date();
  const dayKeys = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today.getTime() + i * 24 * 60 * 60 * 1000);
    return { date: d, key: localDateKey(d, ctx.communityTimeZone) };
  });
  const dayFilter = day && dayKeys.some((d) => d.key === day) ? day : undefined;

  // Same cached read the tab bar below uses (ticket 021) - one query per request.
  const [communities, unreadCount, profilePrivate, communityRules, events] = await Promise.all([
    communitiesRequest,
    getUnreadCount(),
    getProfilePrivate(ctx.supabase, ctx.userId),
    getCommunityRules(ctx.supabase, ctx.communityId),
    listWeeklyFeed(ctx.supabase, ctx.communityId, ctx.userId, ctx.communityTimeZone, { format: formatFilter, dayKey: dayFilter }),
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

  const [hero, ...rest] = events;

  function queryString(next: { format?: FormatFilter; day?: string }) {
    const params = new URLSearchParams();
    const f = next.format ?? formatFilter;
    const d = next.day ?? dayFilter;
    if (f !== "todos") params.set("format", f);
    if (d) params.set("day", d);
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  }

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} currentSlug={slug} />
      <main className="flex-1 space-y-6 px-5 pt-2 pb-6">
        <header className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="font-mono text-xs tracking-widest text-text-muted uppercase">{ctx.communityName}</p>
            <h1 className="text-3xl font-semibold tracking-tight lowercase">esta semana en {ctx.communityName.toLowerCase()}</h1>
            <p className="text-text-muted">proponé un plan, sumate a uno o avisá que vas.</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1 text-sm">
            <InboxBell unreadCount={unreadCount} className="mb-1" />
            <Link href="/profile" className="text-highlight underline">
              tu perfil
            </Link>
            <Link href={`/c/${slug}/invites`} className="text-highlight underline">
              invitar gente
            </Link>
            {canOpenPanel(ctx.role) ? (
              <Link href={`/c/${slug}/panel`} className="text-highlight underline">
                panel
              </Link>
            ) : null}
            <Link href={`/c/${slug}/planes/pasados`} className="text-highlight underline">
              mis planes · pasados
            </Link>
            {canApprove(ctx.role) ? (
              <Link href={`/c/${slug}/solicitudes`} className="text-highlight underline">
                solicitudes
              </Link>
            ) : null}
            {ctx.role === "admin" ? (
              <Link href={`/c/${slug}/tandas`} className="text-highlight underline">
                tandas
              </Link>
            ) : null}
          </div>
        </header>

        {showSocialsNudge ? (
          <Card className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold">sumá tus redes para que te conozcamos mejor</p>
              <p className="text-xs text-text-muted">
                todavía falta {missingLabels.join(", ")}. así te sugerimos mejores planes y gente afín.
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-2">
              <Link href="/profile" className="text-sm text-highlight underline">
                sumar
              </Link>
              <form action={dismissSocialsNudgeAction}>
                <input type="hidden" name="redirect_to" value={`/c/${slug}`} />
                <PendingSubmit className="text-xs text-text-muted underline">
                  cerrar
                </PendingSubmit>
              </form>
            </div>
          </Card>
        ) : null}

        <div className="flex gap-2 overflow-x-auto">
          <Link href={`/c/${slug}${queryString({ day: undefined })}`}>
            <Chip selected={!dayFilter}>todos</Chip>
          </Link>
          {dayKeys.map(({ date, key }) => (
            <Link key={key} href={`/c/${slug}${queryString({ day: key })}`}>
              <Chip selected={dayFilter === key}>{dayChipLabel(date, ctx.communityTimeZone)}</Chip>
            </Link>
          ))}
        </div>

        <div className="flex gap-2">
          {FORMAT_FILTERS.map((f) => (
            <Link key={f.value} href={`/c/${slug}${queryString({ format: f.value })}`}>
              <Chip selected={formatFilter === f.value}>{f.label}</Chip>
            </Link>
          ))}
        </div>

        {events.length === 0 ? (
          <p className="text-text-muted">
            {dayFilter ? "no hay planes ese día todavía." : "no hay planes esta semana todavía."}
          </p>
        ) : (
          <>
            {hero ? (
              <Link href={`/c/${slug}/events/${hero.id}`}>
                <Card className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {hero.locationType !== "in_person" ? <Chip selected>{LOCATION_TYPE_LABELS[hero.locationType]}</Chip> : null}
                    <Chip>{EVENT_TYPE_LABELS[hero.type]}</Chip>
                  </div>
                  <p className="text-sm text-text-muted">próximo plan</p>
                  <p className="text-lg font-medium">{hero.title}</p>
                  <p className="text-sm text-text-muted">
                    {formatDay(hero.startAt, ctx.communityTimeZone, { weekday: "long", day: "numeric", month: "long" })} ·{" "}
                    {formatClock(hero.startAt, ctx.communityTimeZone)}
                  </p>
                  <LocalTimeHint startAt={hero.startAt} communityTimeZone={ctx.communityTimeZone} />
                  <p className="text-sm text-text-muted">
                    {hero.goingCount} de {hero.maxPeople} lugares ocupados
                  </p>
                </Card>
              </Link>
            ) : null}

            {hero ? (
              <FrostedCard className="space-y-2">
                <p className="text-sm font-semibold">por qué te lo mostramos</p>
                <p>{hero.reason}</p>
              </FrostedCard>
            ) : null}

            <div className="space-y-3">
              {rest.map((event) => (
                <Link key={event.id} href={`/c/${slug}/events/${event.id}`}>
                  <Card className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      {event.locationType !== "in_person" ? (
                        <Chip selected>{LOCATION_TYPE_LABELS[event.locationType]}</Chip>
                      ) : null}
                    </div>
                    <p className="text-lg font-medium">{event.title}</p>
                    <p className="text-sm text-text-muted">
                      {formatDay(event.startAt, ctx.communityTimeZone, { weekday: "short", day: "numeric", month: "short" })} ·{" "}
                      {formatClock(event.startAt, ctx.communityTimeZone)} ·{" "}
                      {event.goingCount} de {event.maxPeople}
                    </p>
                    <LocalTimeHint startAt={event.startAt} communityTimeZone={ctx.communityTimeZone} />
                    <p className="text-sm text-highlight">{event.reason}</p>
                  </Card>
                </Link>
              ))}
            </div>
          </>
        )}

        <CommunityRules rules={communityRules} />

        {ctx.communitySlug ? (
          <Link href={`/c/${slug}/propose`}>
            <Button variant="primary" className="w-full">
              proponé un plan
            </Button>
          </Link>
        ) : null}
      </main>

      <MemberTabBar active="semana" communitySlug={slug} />
    </div>
  );
}
