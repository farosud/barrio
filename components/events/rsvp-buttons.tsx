"use client";

// Ticket 008: optimistic RSVP buttons, rolled back on error (acceptance
// criteria). The online_url and address this same page shows are
// server-rendered and gated on the caller's actual "going" RSVP (ticket 006),
// so rsvpAction revalidates the page and the fresh render arrives with its
// response (lib/rsvp/actions.ts).
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-message";
import { rsvpAction } from "@/lib/rsvp/actions";
import type { RsvpStatus } from "@/lib/policy";
import { setLiveGoingCount, useLiveGoingCount } from "./live-going-count";

type RsvpButtonsProps = {
  eventId: string;
  initialStatus: RsvpStatus | null;
  maxPeople: number;
  initialGoingCount: number;
  emailVerified: boolean;
};

type ActionableStatus = "going" | "maybe" | "not_going";

const STATUS_LABELS: Record<RsvpStatus, string> = {
  going: "voy",
  maybe: "quizás",
  waitlist: "en lista de espera",
  not_going: "no voy",
  cancelled: "no voy",
};

/** The going count once this member's answer moves from `from` to `to`, starting from the count the server rendered. */
function expectedCount(serverCount: number, from: RsvpStatus | null, to: RsvpStatus): number {
  const delta = (to === "going" ? 1 : 0) - (from === "going" ? 1 : 0);
  return Math.max(0, serverCount + delta);
}

export function RsvpButtons({ eventId, initialStatus, maxPeople, initialGoingCount, emailVerified }: RsvpButtonsProps) {
  const [status, setStatus] = useState<RsvpStatus | null>(initialStatus);
  // Follows the server count after every fresh render; shows the expected count in between.
  const goingCount = useLiveGoingCount(eventId, initialGoingCount);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!emailVerified) {
    return <p className="text-sm text-text-muted">confirmá tu email para anotarte a este plan.</p>;
  }

  const isFull = goingCount >= maxPeople;

  async function choose(requested: ActionableStatus) {
    setError(null);
    const previousStatus = status;

    // Optimistic: reflect the request immediately, including the
    // capacity-aware fallback to waitlist when requesting "going" on a
    // full event - the server may still disagree, in which case we
    // reconcile below instead of trusting this guess.
    const optimisticStatus: RsvpStatus = requested === "going" && isFull && previousStatus !== "going" ? "waitlist" : requested;
    setStatus(optimisticStatus);
    setLiveGoingCount(eventId, initialGoingCount, expectedCount(initialGoingCount, previousStatus, optimisticStatus));

    setSubmitting(true);
    const result = await rsvpAction(eventId, requested);
    setSubmitting(false);

    if (!result.ok) {
      setStatus(previousStatus);
      setLiveGoingCount(eventId, initialGoingCount, initialGoingCount);
      setError(result.message);
      return;
    }

    // The server may have put a "going" request on the waitlist after all: show what it decided.
    setStatus(result.status);
    setLiveGoingCount(eventId, initialGoingCount, expectedCount(initialGoingCount, previousStatus, result.status));
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Button type="button" variant="secondary" disabled={submitting} onClick={() => choose("maybe")} className="flex-1">
          {status === "maybe" ? "quizás ✓" : "quizás"}
        </Button>
        <Button
          type="button"
          variant={status === "going" || status === "waitlist" ? "primary" : "secondary"}
          disabled={submitting}
          onClick={() => choose("going")}
          className="flex-[2]"
        >
          {status === "going" ? "voy ✓" : status === "waitlist" ? "en espera ✓" : isFull ? "anotarme en espera" : "voy"}
        </Button>
      </div>
      {status && status !== "not_going" && status !== "cancelled" ? (
        <Button type="button" variant="secondary" disabled={submitting} onClick={() => choose("not_going")} className="w-full">
          no voy
        </Button>
      ) : null}
      <FormError message={error} />
      {status ? <p className="text-xs text-text-muted">tu respuesta: {STATUS_LABELS[status]}</p> : null}
    </div>
  );
}
