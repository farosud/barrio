export type DayStripDay = { key: string; weekday: string; day: string; longLabel: string; count: number };

/**
 * Mockup 04's week strip: the next 7 days in one row that always fits
 * (no scrolling), a dot per plan (max 3) and the chosen day in white.
 * Tapping the chosen day again goes back to the whole week.
 * Buttons, not links: the feed filters in the browser (week-feed.tsx).
 */
export function DayStrip({ days, selected, onSelect }: { days: DayStripDay[]; selected?: string; onSelect: (key?: string) => void }) {
  return (
    <nav aria-label="días de la semana" className="grid grid-cols-7 gap-1">
      {days.map((d) => {
        const isSelected = d.key === selected;
        const planLabel = d.count === 0 ? "sin planes" : d.count === 1 ? "1 plan" : d.count + " planes";
        return (
          <button
            key={d.key}
            type="button"
            onClick={() => onSelect(isSelected ? undefined : d.key)}
            aria-current={isSelected ? "date" : undefined}
            aria-label={d.longLabel + ", " + planLabel}
            data-testid="day-strip-day"
            className={
              "flex min-h-[64px] flex-col items-center justify-center gap-0.5 rounded-2xl transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none " +
              (isSelected ? "bg-white text-bg-base" : "text-text-primary hover:bg-white/6")
            }
          >
            <span className={"text-[12px] " + (isSelected ? "text-bg-base/70" : "text-text-muted")}>{d.weekday}</span>
            <span className="text-[19px] leading-6 font-semibold tabular-nums">{d.day}</span>
            <span aria-hidden="true" className="flex h-1.5 gap-0.5">
              {Array.from({ length: Math.min(d.count, 3) }, (_, i) => (
                <span key={i} className={"h-1 w-1 rounded-full " + (isSelected ? "bg-[#ff8a3d]" : "bg-accent-warm")} />
              ))}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
