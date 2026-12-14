"use client";

import { useId } from "react";
import { formatDateEs, timeOptionsWith } from "@/lib/events/datetime-fields";
import { FIELD_CLASS, FIELD_LABEL_CLASS } from "./field-styles";
import { Select } from "./select";

const CALENDAR = (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-text-tertiary" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3.5" y="5" width="17" height="15" rx="3" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </svg>
);

type DateFieldProps = { label: string; value: string; onChange: (next: string) => void; invalid?: boolean };

/**
 * A date picker that always reads "dom 20 dic": the native <input type="date">
 * sits invisibly over the visible text, so a tap still opens the OS picker
 * (dark, because the app sets color-scheme: dark) but its US-style display
 * never shows. value is "YYYY-MM-DD".
 */
export function DateField({ label, value, onChange, invalid = false }: DateFieldProps) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={`block ${FIELD_LABEL_CLASS}`}>
        {label}
      </label>
      <div className={`${FIELD_CLASS} relative flex items-center justify-between gap-2 focus-within:border-white/30 focus-within:ring-2 focus-within:ring-accent-warm ${invalid ? "border-danger" : ""}`}>
        <span className={value ? "text-text-primary" : "text-text-tertiary"}>{formatDateEs(value) || "elegí el día"}</span>
        {CALENDAR}
        <input
          id={id}
          type="date"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onClick={(event) => {
            try {
              event.currentTarget.showPicker?.();
            } catch {
              // The browser refused (no user gesture, or no picker support): the native control still handles the tap.
            }
          }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 focus-visible:outline-none"
        />
      </div>
    </div>
  );
}

type TimeFieldProps = { label: string; value: string; onChange: (next: string) => void; invalid?: boolean; className?: string };

/** A 24h time in 15-minute steps ("20:00"), as a styled select so phones show their own wheel and the display never turns into AM/PM. */
export function TimeField({ label, value, onChange, invalid = false, className = "" }: TimeFieldProps) {
  const id = useId();
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label htmlFor={id} className={`block ${FIELD_LABEL_CLASS}`}>
        {label}
      </label>
      <Select id={id} value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={invalid || undefined} className={invalid ? "border-danger" : ""}>
        {timeOptionsWith(value).map((time) => (
          <option key={time} value={time}>
            {time}
          </option>
        ))}
      </Select>
    </div>
  );
}
