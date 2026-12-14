import Link from "next/link";
import { Card } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { cancelSeriesFormAction } from "@/lib/events/series-actions";
import { cancellableSeriesDates, type SeriesDate } from "@/lib/events/series";
import { formatClock, formatDay } from "@/lib/time/zone";

type SeriesSectionProps = {
  slug: string;
  eventId: string;
  timeZone: string;
  dates: SeriesDate[];
  canManage: boolean;
  now: Date;
};

const STATUS_NOTES: Record<SeriesDate["status"], string> = {
  pending_approval: "esperando aprobación",
  published: "",
  rejected: "no aprobado",
  cancelled: "cancelado",
};

/** A plan that is one date of a weekly series: lists every date and, for whoever manages it, cancels the rest of the series. */
export function SeriesSection({ slug, eventId, timeZone, dates, canManage, now }: SeriesSectionProps) {
  if (dates.length < 2) return null;
  const upcoming = cancellableSeriesDates(dates, now);

  return (
    <Card className="space-y-3" data-testid="series">
      <p className="text-sm font-semibold">parte de una serie semanal · {dates.length} fechas</p>
      <ul className="space-y-1 text-sm">
        {dates.map((date) => {
          const note = STATUS_NOTES[date.status];
          const label = `${formatDay(date.startAt, timeZone, { weekday: "short", day: "numeric", month: "short" })} · ${formatClock(date.startAt, timeZone)}`;
          return (
            <li key={date.id} className="flex items-center justify-between gap-2">
              {date.id === eventId ? (
                <span className="text-text-primary">{label} · esta fecha</span>
              ) : (
                <Link href={`/c/${slug}/events/${date.id}`} className="text-highlight underline">
                  {label}
                </Link>
              )}
              {note ? <span className="text-xs text-text-muted">{note}</span> : null}
            </li>
          );
        })}
      </ul>
      {canManage && upcoming.length > 0 ? (
        <details className="rounded-2xl border border-white/10 p-4">
          <summary className="cursor-pointer text-sm text-warning">cancelar toda la serie</summary>
          <form action={cancelSeriesFormAction} className="mt-3 space-y-3">
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="slug" value={slug} />
            <p className="text-sm text-text-muted">
              cancela las {upcoming.length} fechas que faltan, y les avisamos a quienes se anotaron. las fechas pasadas quedan como estaban.
            </p>
            <textarea
              name="note"
              placeholder="nota para quienes se anotaron (opcional)"
              className="w-full rounded-xl border border-white/10 bg-bg-sheet px-4 py-3 text-text-primary placeholder:text-text-muted/60"
            />
            <SubmitButton variant="secondary" className="w-full">
              sí, cancelar toda la serie
            </SubmitButton>
          </form>
        </details>
      ) : null}
    </Card>
  );
}
