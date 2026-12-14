"use client";

// P0G-11 (spec 3.2): the last screen's "3 first-week picks", each with an
// RSVP or skip action. "voy" reuses lib/rsvp/actions.ts's rsvpAction -
// same write path as the real feed's RsvpButtons (components/events/rsvp-buttons.tsx)
// so a pick RSVP'd here is the exact same `going` row. "ahora no" is a
// local-only skip: onboarding never needs a server record of "not
// interested in this one plan", the member can always change their mind
// from the event page itself afterwards.
import { useState, useTransition } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormError } from "@/components/ui/form-message";
import { EVENT_TYPE_LABELS, LOCATION_TYPE_LABELS } from "@/lib/events/labels";
import { rsvpAction } from "@/lib/rsvp/actions";
import type { EventType, LocationType } from "@/lib/policy";

type PickCardProps = {
  eventId: string;
  href: string;
  title: string;
  reason: string;
  dayLabel: string;
  timeLabel: string;
  eventType: EventType;
  locationType: LocationType;
};

type Choice = "pending" | "going" | "skipped";

export function PickCard({ eventId, href, title, reason, dayLabel, timeLabel, eventType, locationType }: PickCardProps) {
  const [choice, setChoice] = useState<Choice>("pending");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function chooseGoing() {
    setError(null);
    startTransition(async () => {
      const result = await rsvpAction(eventId, "going");
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setChoice("going");
    });
  }

  return (
    <Card className="space-y-3 p-5">
      <div className="flex flex-wrap gap-2">
        {locationType !== "in_person" ? <Badge tone="accent">{LOCATION_TYPE_LABELS[locationType]}</Badge> : null}
        <Badge>{EVENT_TYPE_LABELS[eventType]}</Badge>
      </div>
      <div className="space-y-1">
        <Link href={href} className="block text-heading underline-offset-2 hover:underline">
          {title}
        </Link>
        <p className="text-caption text-text-tertiary">
          {dayLabel} · {timeLabel}
        </p>
        <p className="text-caption text-accent-reason">{reason}</p>
      </div>
      {choice === "pending" ? (
        <div className="flex gap-2">
          <Button type="button" variant="primary" size="md" className="flex-1" disabled={pending} onClick={chooseGoing}>
            voy
          </Button>
          <Button type="button" variant="secondary" size="md" className="flex-1" disabled={pending} onClick={() => setChoice("skipped")}>
            ahora no
          </Button>
        </div>
      ) : (
        <p className="text-caption text-text-tertiary">{choice === "going" ? "anotado - decís \"voy\" ✓" : "ok, por ahora no."}</p>
      )}
      <FormError message={error} />
    </Card>
  );
}
