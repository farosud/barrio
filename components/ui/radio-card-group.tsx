"use client";

import { useId, type ReactNode } from "react";

export type RadioCardOption<T extends string> = {
  value: T;
  label: string;
  hint?: ReactNode;
  /** Not available to this member: dimmed with a lock, and a tap calls onLockedPress instead of choosing it. */
  locked?: boolean;
};

type RadioCardGroupProps<T extends string> = {
  label: string;
  options: RadioCardOption<T>[];
  value: T | null;
  onChange: (next: T) => void;
  onLockedPress?: (value: T) => void;
};

const LOCK = (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-warning" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);

/**
 * Stacked choice rows (mockup 06, "tipo de plan"): the chosen row is white
 * with dark text and a filled dot, the others are dark cards with a ring,
 * locked ones are dimmed with a lock. Rows are buttons named by their title
 * (the hint is the description), so they read well and stay easy to tap.
 */
export function RadioCardGroup<T extends string>({ label, options, value, onChange, onLockedPress }: RadioCardGroupProps<T>) {
  const base = useId();
  return (
    <div role="group" aria-label={label} className="space-y-2">
      {options.map((option) => {
        const selected = option.value === value;
        const labelId = `${base}-${option.value}-label`;
        const hintId = `${base}-${option.value}-hint`;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            aria-disabled={option.locked || undefined}
            aria-labelledby={labelId}
            aria-describedby={option.hint ? hintId : undefined}
            onClick={() => (option.locked ? onLockedPress?.(option.value) : onChange(option.value))}
            className={`flex min-h-[56px] w-full items-center justify-between gap-3 rounded-[22px] border px-5 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none motion-reduce:transition-none ${
              selected ? "border-white bg-white text-bg-base" : `border-line bg-bg-card text-text-primary ${option.locked ? "opacity-55" : "hover:bg-bg-raised"}`
            }`}
          >
            <span className="min-w-0">
              <span id={labelId} className="block text-[15px] leading-snug font-semibold">
                {option.label}
              </span>
              {option.hint ? (
                <span id={hintId} className={`block text-xs leading-snug ${selected ? "text-bg-base/65" : "text-text-muted"}`}>
                  {option.hint}
                </span>
              ) : null}
            </span>
            {option.locked ? (
              LOCK
            ) : (
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${selected ? "border-bg-base" : "border-white/35"}`}
              >
                {selected ? <span className="h-2.5 w-2.5 rounded-full bg-bg-base" /> : null}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
