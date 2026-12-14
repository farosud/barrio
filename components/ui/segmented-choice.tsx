"use client";

import type { ReactNode } from "react";

export type SegmentedChoiceOption<T extends string> = { value: T; label: ReactNode; hint?: ReactNode };

type SegmentedChoiceProps<T extends string> = {
  /** Names the group for assistive tech ("formato", "a quién le llega"). */
  label: string;
  options: SegmentedChoiceOption<T>[];
  /** null while nothing is chosen yet (a required choice with no default). */
  value: T | null;
  onChange: (next: T) => void;
  id?: string;
};

/**
 * A pill track of 2-3 mutually exclusive choices: the chosen one is white.
 * Options with a `hint` become taller two-line segments (label + a muted
 * explanation), used for the required "a quién le llega" choice. Buttons use
 * aria-pressed like Chip, so one tap picks and a second tap keeps it.
 */
export function SegmentedChoice<T extends string>({ label, options, value, onChange, id }: SegmentedChoiceProps<T>) {
  const tall = options.some((option) => option.hint);
  return (
    <div
      id={id}
      role="group"
      aria-label={label}
      className={`grid gap-1 border border-line-strong bg-bg-card p-1 ${tall ? "rounded-[26px]" : "rounded-full"}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={`flex flex-col items-center justify-center text-center transition-colors focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none motion-reduce:transition-none ${
              tall ? "min-h-[76px] gap-0.5 rounded-[22px] px-3 py-3" : "h-11 rounded-full px-3"
            } ${selected ? "bg-white text-bg-base" : "text-text-muted hover:text-text-primary"}`}
          >
            <span className={`text-sm leading-tight ${selected ? "font-semibold" : "font-medium"}`}>{option.label}</span>
            {option.hint ? <span className={`text-xs leading-snug ${selected ? "text-bg-base/65" : "text-text-muted"}`}>{option.hint}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
