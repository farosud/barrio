import Link from "next/link";
import { Card } from "@/components/ui/card";
import { FIELD_CLASS } from "@/components/ui/field-styles";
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
      <p className="text-headline">parte de una serie semanal · {dates.length} fechas</p>
      <ul className="divide-y divide-line text-[15px]">
        {dates.map((date) => {
          const note = STATUS_NOTES[date.status];
          const label = `${formatDay(date.startAt, timeZone, { weekday: "short", day: "numeric", month: "short" })} · ${formatClock(date.startAt, timeZone)}`;
          return (
            <li key={date.id} className="flex min-h-11 items-center justify-between gap-2">
              {date.id === eventId ? (
                <span className="font-semibold text-text-primary">{label} · esta fecha</span>
              ) : (
                <Link href={`/c/${slug}/events/${date.id}`} className="flex min-h-11 flex-1 items-center text-text-sub hover:text-text-primary">
                  {label}
                </Link>
              )}
              {note ? <span className="text-xs text-text-muted">{note}</span> : null}
            </li>
          );
        })}
      </ul>
      {canManage && upcoming.length > 0 ? (
        <details className="rounded-2xl bg-bg-raised">
          <summary className="flex min-h-[52px] cursor-pointer list-none items-center px-4 text-[15px] text-warning [&::-webkit-details-marker]:hidden">cancelar toda la serie</summary>
          <form action={cancelSeriesFormAction} className="space-y-3 px-4 pb-4">
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="slug" value={slug} />
            <p className="text-sm text-text-muted">
              cancela las {upcoming.length} fechas que faltan, y les avisamos a quienes se anotaron. las fechas pasadas quedan como estaban.
            </p>
            <textarea
              name="note"
              placeholder="nota para quienes se anotaron (opcional)"
              className={FIELD_CLASS + " h-auto min-h-[88px] py-3"}
            />
            <SubmitButton variant="danger" className="w-full">
              sí, cancelar toda la serie
            </SubmitButton>
          </form>
        </details>
      ) : null}
    </Card>
  );
}
