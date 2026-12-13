"use client";

// Ticket 008: optimistic RSVP buttons, rolled back on error (acceptance
// criteria). A successful change also calls router.refresh() - the
// online_url this same page shows is server-rendered and RLS-gated on the
// caller's actual "going" RSVP (ticket 006), so the client has to ask the
// server to re-render once the RSVP lands before that link can appear.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-message";
import { rsvpAction } from "@/lib/rsvp/actions";
import type { RsvpStatus } from "@/lib/policy";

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

export function RsvpButtons({ eventId, initialStatus, maxPeople, initialGoingCount, emailVerified }: RsvpButtonsProps) {
  const router = useRouter();
  const [status, setStatus] = useState<RsvpStatus | null>(initialStatus);
  const [goingCount, setGoingCount] = useState(initialGoingCount);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!emailVerified) {
    return <p className="text-sm text-text-muted">confirmá tu email para anotarte a este plan.</p>;
  }

  const isFull = goingCount >= maxPeople;

  async function choose(requested: ActionableStatus) {
    setError(null);
    const previousStatus = status;
    const previousGoingCount = goingCount;

    // Optimistic: reflect the request immediately, including the
    // capacity-aware fallback to waitlist when requesting "going" on a
    // full event - the server may still disagree, in which case we
    // reconcile below instead of trusting this guess.
    const optimisticStatus: RsvpStatus = requested === "going" && isFull && previousStatus !== "going" ? "waitlist" : requested;
    setStatus(optimisticStatus);
    if (previousStatus === "going" && requested !== "going") setGoingCount((c) => Math.max(0, c - 1));
    if (previousStatus !== "going" && optimisticStatus === "going") setGoingCount((c) => c + 1);

    setSubmitting(true);
    const result = await rsvpAction(eventId, requested);
    setSubmitting(false);

    if (!result.ok) {
      setStatus(previousStatus);
      setGoingCount(previousGoingCount);
      setError(result.message);
      return;
    }

    setStatus(result.status);
    router.refresh();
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
