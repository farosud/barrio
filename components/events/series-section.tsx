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

  // Closed by default so the plan's own controls ("tu plan") stay near the top of the page; opened when some date is not simply published, so a cancelled or pending date is not hidden.
  const needsAttention = dates.some((date) => date.status !== "published");

  return (
    <Card data-testid="series">
      <details open={needsAttention} className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
          <span className="text-heading">serie semanal · {dates.length} fechas</span>
          <span className="flex shrink-0 items-center gap-1 text-secondary text-text-secondary">
            <span className="group-open:hidden">ver</span>
            <span className="hidden group-open:inline">ocultar</span>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
        </summary>
        <div className="mt-3 space-y-3">
          <ul className="divide-y divide-line text-body">
            {dates.map((date) => {
              const note = STATUS_NOTES[date.status];
              const label = `${formatDay(date.startAt, timeZone, { weekday: "short", day: "numeric", month: "short" })} · ${formatClock(date.startAt, timeZone)}`;
              return (
                <li key={date.id} className="flex min-h-11 items-center justify-between gap-2">
                  {date.id === eventId ? (
                    <span className="font-semibold text-text-primary">{label} · esta fecha</span>
                  ) : (
                    <Link href={`/c/${slug}/events/${date.id}`} className="flex min-h-11 flex-1 items-center text-text-secondary hover:text-text-primary">
                      {label}
                    </Link>
                  )}
                  {note ? <span className="text-caption text-text-tertiary">{note}</span> : null}
                </li>
              );
            })}
          </ul>
        {canManage && upcoming.length > 0 ? (
          <details className="rounded-2xl bg-bg-raised">
            <summary className="flex min-h-[52px] cursor-pointer list-none items-center px-4 text-label text-warning [&::-webkit-details-marker]:hidden">cancelar toda la serie</summary>
            <form action={cancelSeriesFormAction} className="space-y-3 px-4 pb-4">
              <input type="hidden" name="event_id" value={eventId} />
              <input type="hidden" name="slug" value={slug} />
              <p className="text-secondary text-text-secondary">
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
        </div>
      </details>
    </Card>
  );
}
