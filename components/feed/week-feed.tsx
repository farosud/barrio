"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { CHIP_BASE, CHIP_SELECTED, CHIP_UNSELECTED } from "@/components/ui/chip";
import { LocalTimeHint } from "@/components/ui/local-time-hint";
import { DayStrip, type DayStripDay } from "@/components/feed/day-strip";
import { RsvpPill } from "@/components/feed/rsvp-pill";
import { EVENT_COVER_GRADIENTS, heroCoverBackground } from "@/lib/events/cover-style";
import { EVENT_TYPE_LABELS, LOCATION_TYPE_LABELS } from "@/lib/events/labels";
import { feedHref, parseFormatFilter, selectFormat, type FormatFilter } from "@/lib/feed/filters";
import type { EventType, LocationType, RsvpStatus } from "@/lib/policy";

/** One plan of the week, already ranked on the server, with its display strings made there. */
export type WeekFeedEvent = {
  id: string;
  type: EventType;
  title: string;
  startAt: string;
  locationType: LocationType;
  goingCount: number;
  maxPeople: number;
  reason: string;
  /** "jue 17 · 21:00 · quinta sección · 2 lugares" */
  meta: string;
  /** YYYY-MM-DD in the community's time zone, to match the day strip. */
  dayKey: string;
};

type WeekFeedProps = {
  slug: string;
  timeZone: string;
  /** The 7 days of the strip, without counts (counts follow the format filter). */
  days: Omit<DayStripDay, "count">[];
  /** The whole week in ranked order, before type diversity, every format included. */
  events: WeekFeedEvent[];
  rsvpStatuses: Record<string, RsvpStatus>;
  initialFormat: FormatFilter;
  initialDay?: string;
  /** The socials nudge, rendered on the server and placed between the hero and the rows. */
  nudge?: ReactNode;
};

const FORMAT_FILTERS: { value: FormatFilter; label: string }[] = [
  { value: "todos", label: "todos" },
  { value: "presencial", label: "presencial" },
  { value: "online", label: "online" },
];

/**
 * The feed's day strip, format chips, hero and rows. The server sends the whole
 * week once; tapping a day or a format filters it here, in memory, and only
 * updates the URL (history.pushState), so there is no server round trip and no
 * loading skeleton. Deep links (?format=, ?day=) arrive already filtered through
 * initialFormat/initialDay, and back/forward re-reads the URL on popstate.
 */
export function WeekFeed({ slug, timeZone, days, events, rsvpStatuses, initialFormat, initialDay, nudge }: WeekFeedProps) {
  const [format, setFormat] = useState<FormatFilter>(initialFormat);
  const [day, setDay] = useState<string | undefined>(initialDay);
  const dayKeys = useMemo(() => days.map((d) => d.key), [days]);

  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      setFormat(parseFormatFilter(params.get("format")));
      const d = params.get("day");
      setDay(d && dayKeys.includes(d) ? d : undefined);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [dayKeys]);

  function choose(nextFormat: FormatFilter, nextDay: string | undefined) {
    if (nextFormat === format && nextDay === day) return;
    setFormat(nextFormat);
    setDay(nextDay);
    const href = feedHref(slug, nextFormat, nextDay);
    if (href !== window.location.pathname + window.location.search) window.history.pushState(null, "", href);
  }

  const byFormat = useMemo(() => selectFormat(events, format), [events, format]);
  const shown = day ? byFormat.filter((e) => e.dayKey === day) : byFormat;
  const countByDay = new Map<string, number>();
  for (const e of byFormat) countByDay.set(e.dayKey, (countByDay.get(e.dayKey) ?? 0) + 1);
  const stripDays: DayStripDay[] = days.map((d) => ({ ...d, count: countByDay.get(d.key) ?? 0 }));
  const [hero, ...rest] = shown;

  return (
    <>
      <DayStrip days={stripDays} selected={day} onSelect={(key) => choose(format, key)} />

      <nav aria-label="formato" className="flex gap-2">
        {FORMAT_FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => choose(f.value, day)}
            aria-current={format === f.value ? "true" : undefined}
            className={CHIP_BASE + " " + (format === f.value ? CHIP_SELECTED : CHIP_UNSELECTED)}
          >
            {f.label}
          </button>
        ))}
      </nav>

      {shown.length === 0 ? (
        <div className="space-y-3 rounded-card border border-dashed border-line-strong px-5 py-8 text-center">
          <p className="text-text-sub">{day ? "no hay planes ese día todavía." : "no hay planes esta semana todavía."}</p>
          <Link href={"/c/" + slug + "/propose"} className="text-sm font-semibold text-highlight">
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
              <div className="absolute top-4 left-4 flex gap-2">
                <span className="rounded-full bg-black/45 px-3 py-1.5 text-[13px] text-white backdrop-blur">para vos</span>
                {hero.locationType !== "in_person" ? (
                  <span className="rounded-full bg-black/45 px-3 py-1.5 text-[13px] text-white backdrop-blur">
                    {LOCATION_TYPE_LABELS[hero.locationType]}
                  </span>
                ) : null}
              </div>
              <Link
                href={"/c/" + slug + "/events/" + hero.id}
                className="block space-y-1.5 px-5 pt-[112px] pb-4 after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
              >
                <p className="text-[13px] text-white/75">{EVENT_TYPE_LABELS[hero.type]}</p>
                <h2 className="text-[26px] leading-[1.1] font-bold tracking-tight text-white">{hero.title}</h2>
                <p className="text-[14px] text-white/80">{hero.meta}</p>
                <LocalTimeHint startAt={hero.startAt} communityTimeZone={timeZone} />
              </Link>
              {/* The reason line opens "por qué te lo mostramos" (/por-que); it sits above the card-wide link. */}
              <div className="relative z-10 flex min-h-11 items-center px-5 pr-32 pb-4 -mt-3">
                <Link
                  href={"/c/" + slug + "/events/" + hero.id + "/por-que"}
                  className="text-[13px] text-accent-reason underline decoration-accent-reason/40 underline-offset-4 focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
                >
                  <span className="sr-only">por qué te lo mostramos: </span>
                  {hero.reason}
                </Link>
              </div>
              <div className="absolute right-4 bottom-4 z-10">
                <RsvpPill
                  eventId={hero.id}
                  eventTitle={hero.title}
                  href={"/c/" + slug + "/events/" + hero.id}
                  initialStatus={rsvpStatuses[hero.id] ?? null}
                  isFull={hero.goingCount >= hero.maxPeople}
                />
              </div>
            </article>
          ) : null}

          {nudge}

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
                    <p className="line-clamp-2 text-[17px] leading-tight font-semibold">{event.title}</p>
                    <p className="truncate text-[13px] text-text-muted">{event.meta}</p>
                    <p className="truncate text-[13px] text-accent-reason">{event.reason}</p>
                  </Link>
                  <div className="relative z-10">
                    <RsvpPill
                      eventId={event.id}
                      eventTitle={event.title}
                      href={"/c/" + slug + "/events/" + event.id}
                      initialStatus={rsvpStatuses[event.id] ?? null}
                      isFull={event.goingCount >= event.maxPeople}
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </>
  );
}
