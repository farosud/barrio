import Link from "next/link";
import { Card } from "@/components/ui/card";
import { EVENT_TYPE_LABELS } from "@/lib/events/labels";
import type { HostedEvent, HostedEventStatus } from "@/lib/events/hosted";
import { formatClock, formatDay } from "@/lib/time/zone";

type HostedPlanListProps = {
  communitySlug: string;
  timeZone: string;
  events: HostedEvent[];
};

const STATUS_LABELS: Record<HostedEventStatus, string> = {
  pending_approval: "esperando aprobación",
  published: "publicado",
  rejected: "no aprobado",
  cancelled: "cancelado",
};

/** The plans the member hosts or co-hosts, one card each, linking to the plan page (which has the host tools). */
export function HostedPlanList({ communitySlug, timeZone, events }: HostedPlanListProps) {
  return (
    <div className="space-y-3">
      {events.map((event) => (
        <Link key={event.id} href={`/c/${communitySlug}/events/${event.id}`} className="block">
          <Card className="space-y-2">
            <p className="text-heading">{event.title}</p>
            <p className="text-secondary text-text-secondary">
              {formatDay(event.startAt, timeZone, { weekday: "short", day: "numeric", month: "short" })} ·{" "}
              {formatClock(event.startAt, timeZone)} · {EVENT_TYPE_LABELS[event.type]}
            </p>
            <p className="text-secondary text-highlight">
              {STATUS_LABELS[event.status]}
              {event.role === "cohost" ? " · coanfitrión" : ""}
              {event.inSeries ? " · serie semanal" : ""}
            </p>
          </Card>
        </Link>
      ))}
    </div>
  );
}
