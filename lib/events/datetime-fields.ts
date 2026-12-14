// Pure helpers behind the date and time fields of the propose and edit forms.
// Values stay in the "YYYY-MM-DDTHH:mm" wall-clock shape the server actions
// already take (what <input type="datetime-local"> used to give); the fields
// only split it into a date and a 24h time so both can be shown in Spanish.

const WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export const DEFAULT_TIME = "20:00";

export function splitLocal(value: string): { date: string; time: string } {
  const [date = "", time = ""] = value.split("T");
  return { date, time: time.slice(0, 5) };
}

/** A date with no time gets the default evening slot; no date means no value. */
export function joinLocal(date: string, time: string): string {
  if (!date) return "";
  return `${date}T${time || DEFAULT_TIME}`;
}

function utcMs(date: string): number {
  const [y = 0, m = 1, d = 1] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(date: string, days: number): string {
  return new Date(utcMs(date) + days * 86_400_000).toISOString().slice(0, 10);
}

/** "dom 20 dic" - the same in every browser, unlike the native date input's own display. */
export function formatDateEs(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "";
  const d = new Date(utcMs(date));
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "dom 20 dic · 08:00" (24h). */
export function formatLocalEs(value: string): string {
  const { date, time } = splitLocal(value);
  const day = formatDateEs(date);
  if (!day) return "";
  return time ? `${day} · ${time}` : day;
}

/** Every `step` minutes of the day, "00:00" to "23:45". */
export function timeOptions(step = 15): string[] {
  const out: string[] = [];
  for (let minutes = 0; minutes < 24 * 60; minutes += step) {
    out.push(`${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`);
  }
  return out;
}

/** The slot list plus the current value when it falls between slots (an imported 19:07, say), so nothing is silently rounded. */
export function timeOptionsWith(current: string, step = 15): string[] {
  const options = timeOptions(step);
  if (!/^\d{2}:\d{2}$/.test(current) || options.includes(current)) return options;
  return [...options, current].sort();
}

export type DayShortcut = { key: string; label: string; date: string };

/** hoy, mañana and the next sáb and dom after that - one tap for the usual choices. */
export function dayShortcuts(today: string): DayShortcut[] {
  const shortcuts: DayShortcut[] = [
    { key: "hoy", label: "hoy", date: today },
    { key: "manana", label: "mañana", date: addDays(today, 1) },
  ];
  for (const weekday of [6, 0]) {
    let date = addDays(today, 2);
    while (new Date(utcMs(date)).getUTCDay() !== weekday) date = addDays(date, 1);
    shortcuts.push({ key: WEEKDAYS[weekday]!, label: formatDateEs(date).slice(0, 6).trim(), date });
  }
  return shortcuts;
}

/** The end of a plan from just a clock time: the start's day, or the next day when that time has already passed. */
export function endFromTime(startAt: string, endTime: string): string {
  const { date, time } = splitLocal(startAt);
  if (!date || !endTime) return "";
  return joinLocal(endTime <= time ? addDays(date, 1) : date, endTime);
}

/** Two hours after the start, as the suggested end when someone adds one. */
export function defaultEnd(startAt: string): string {
  const { date, time } = splitLocal(startAt);
  if (!date) return "";
  const [h = 0, m = 0] = (time || DEFAULT_TIME).split(":").map(Number);
  const total = h * 60 + m + 120;
  const endDate = total >= 24 * 60 ? addDays(date, 1) : date;
  const minutes = total % (24 * 60);
  return joinLocal(endDate, `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`);
}
