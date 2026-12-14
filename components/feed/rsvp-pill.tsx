"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { rsvpAction } from "@/lib/rsvp/actions";
import type { RsvpStatus } from "@/lib/policy";

type RsvpPillProps = {
  eventId: string;
  eventTitle: string;
  href: string;
  initialStatus: RsvpStatus | null;
  isFull: boolean;
  /** "hero" is the featured plan's one solid-white action; "row" (the list) is an outlined pill. */
  variant?: "hero" | "row";
};

const PILL = "inline-flex h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-[18px] text-button-sm transition active:scale-[0.97] motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none";

/**
 * The feed's one-tap "voy" (mockup 04). Not answered yet: a white pill that
 * RSVPs going (or waitlist when full - set_rsvp decides). Already answered:
 * a quiet pill that opens the plan, where changing the answer lives, so a
 * stray tap on the feed never cancels anyone's spot.
 */
export function RsvpPill({ eventId, eventTitle, href, initialStatus, isFull, variant = "row" }: RsvpPillProps) {
  const router = useRouter();
  const [status, setStatus] = useState<RsvpStatus | null>(initialStatus);
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);

  const answered = status === "going" || status === "waitlist" || status === "maybe";
  if (answered) {
    const label = status === "going" ? "vas ✓" : status === "waitlist" ? "en espera" : "quizás";
    return (
      <Link href={href} aria-label={label + ", " + eventTitle} className={PILL + " border border-line-strong bg-white/8 text-text-primary"}>
        {label}
      </Link>
    );
  }

  async function go() {
    setFailed(false);
    setSubmitting(true);
    setStatus(isFull ? "waitlist" : "going");
    const result = await rsvpAction(eventId, "going");
    setSubmitting(false);
    if (!result.ok) {
      setStatus(initialStatus);
      setFailed(true);
      return;
    }
    setStatus(result.status);
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={go}
      disabled={submitting}
      aria-label={(isFull ? "anotarme en espera, " : "voy, ") + eventTitle}
      title={failed ? "no se pudo, probá de nuevo" : undefined}
      className={PILL + (variant === "hero" ? " bg-white text-bg-base" : " border border-white/25 text-text-primary hover:bg-white/6") + " disabled:opacity-60" + (failed ? " ring-2 ring-danger" : "")}
    >
      {failed ? "reintentar" : isFull ? "espera" : "voy"}
    </button>
  );
}
