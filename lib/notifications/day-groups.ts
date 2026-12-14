import { DEFAULT_TIME_ZONE } from "@/lib/time/zone";

export type DayGroup<T> = { key: string; label: string; items: T[] };

function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** "hoy", "ayer", or "lun 14 dic" - the heading for a day's notices. */
export function dayLabel(date: Date, now: Date, timeZone: string = DEFAULT_TIME_ZONE): string {
  const key = dayKey(date, timeZone);
  if (key === dayKey(now, timeZone)) return "hoy";
  if (key === dayKey(new Date(now.getTime() - 24 * 60 * 60 * 1000), timeZone)) return "ayer";
  return new Intl.DateTimeFormat("es-AR", { timeZone, weekday: "short", day: "numeric", month: "short" })
    .format(date)
    .replace(/\./g, "")
    .replace(",", "");
}

/** Groups items (already newest first) under their day, keeping the order. */
export function groupByDay<T>(items: readonly T[], createdAt: (item: T) => string, now: Date, timeZone: string = DEFAULT_TIME_ZONE): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const item of items) {
    const date = new Date(createdAt(item));
    const key = dayKey(date, timeZone);
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.items.push(item);
    } else {
      groups.push({ key, label: dayLabel(date, now, timeZone), items: [item] });
    }
  }
  return groups;
}
