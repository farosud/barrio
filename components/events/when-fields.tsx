"use client";

import { useState } from "react";
import { Chip } from "@/components/ui/chip";
import { DateField, TimeField } from "@/components/ui/date-time-field";
import { FormError } from "@/components/ui/form-message";
import { dayShortcuts, defaultEnd, endFromTime, joinLocal, splitLocal } from "@/lib/events/datetime-fields";
import { toZonedLocal } from "@/lib/time/zone";

type WhenFieldsProps = {
  /** "YYYY-MM-DDTHH:mm" wall-clock time in the community's zone. */
  startAt: string;
  /** Same shape, or "" when the plan has no end time. */
  endAt: string;
  onStartChange: (next: string) => void;
  onEndChange: (next: string) => void;
  timeZone: string;
  startError?: string | null;
  endError?: string | null;
};

/**
 * "cuándo" for the propose and edit forms: day shortcuts, a date that reads
 * "dom 20 dic", a 24h time, and an end time that stays out of the way until
 * someone asks for it. The values keep the datetime-local shape the actions take.
 */
export function WhenFields({ startAt, endAt, onStartChange, onEndChange, timeZone, startError = null, endError = null }: WhenFieldsProps) {
  const [today] = useState(() => toZonedLocal(new Date(), timeZone).slice(0, 10));
  const [endOpen, setEndOpen] = useState(false);
  const start = splitLocal(startAt);
  const end = splitLocal(endAt);
  const showEnd = endOpen || endAt !== "";

  /** The end keeps its clock time and follows the start's day (or the next one, past midnight), so moving the day never leaves an end before the start. */
  function changeStart(next: string) {
    onStartChange(next);
    if (endAt && end.time) onEndChange(endFromTime(next, end.time));
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-x-2" role="group" aria-label="atajos de día">
        {dayShortcuts(today).map((shortcut) => (
          <Chip key={shortcut.key} selected={start.date === shortcut.date} onClick={() => changeStart(joinLocal(shortcut.date, start.time))}>
            {shortcut.label}
          </Chip>
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
        <DateField label="día" value={start.date} onChange={(date) => changeStart(joinLocal(date, start.time))} invalid={Boolean(startError)} />
        <TimeField label="hora" value={start.time || "20:00"} onChange={(time) => changeStart(joinLocal(start.date, time))} invalid={Boolean(startError)} />
      </div>
      <FormError message={startError} />

      {showEnd ? (
        <div className="flex items-end gap-3">
          <TimeField
            className="flex-1"
            label="hasta las"
            value={end.time || splitLocal(defaultEnd(startAt)).time}
            onChange={(time) => onEndChange(endFromTime(startAt, time))}
            invalid={Boolean(endError)}
          />
          <button
            type="button"
            onClick={() => {
              onEndChange("");
              setEndOpen(false);
            }}
            className="inline-flex h-[52px] items-center rounded-full px-3 text-sm font-semibold text-text-muted hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
          >
            quitar
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setEndOpen(true);
            onEndChange(defaultEnd(startAt));
          }}
          className="inline-flex h-11 items-center rounded-full bg-bg-raised px-5 text-sm font-semibold text-text-primary transition-colors hover:bg-bg-raised/80 focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
        >
          + sumar hora de fin
        </button>
      )}
      <FormError message={endError} />
    </div>
  );
}
