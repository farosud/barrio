// Plain module (not "use client") so server components can concatenate it - a constant exported from a client module arrives as a client reference, not a string.
/** One row in an ActionSheet - a full-width 52px target. */
export const SHEET_ROW_CLASS =
  "flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl bg-bg-raised px-4 text-left text-[15px] text-text-primary transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none";
