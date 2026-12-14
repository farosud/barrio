// Ticket 018: waves. Pure helpers - form parsing, es-AR copy and the notice
// text. The rules themselves (who may manage waves, link validity, limits)
// live in SQL (20261213200002 to 200004); these only shape input and copy.

export const WAVE_NAME_MAX = 60;
export const WAVE_TAG_MAX = 30;
export const WAVE_SIZE_MIN = 1;
export const WAVE_SIZE_MAX = 5000;

export type WaveStatus = "scheduled" | "open" | "closed";

export const WAVE_STATUS_LABELS: Record<WaveStatus, string> = {
  scheduled: "programada",
  open: "abierta",
  closed: "cerrada",
};

const TAG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The cohort tag as the database stores it: trimmed and lowercase. Null when it is not a valid tag. */
export function normalizeCohortTag(raw: unknown): string | null {
  const tag = String(raw ?? "").trim().toLowerCase();
  if (tag.length < 1 || tag.length > WAVE_TAG_MAX) return null;
  return TAG_PATTERN.test(tag) ? tag : null;
}

/**
 * A "datetime-local" form value ("2026-12-20T18:30") as an instant. The
 * browser sends no zone, so it is read as Argentina time (UTC-3, no daylight
 * saving), the same zone the rest of the app shows. Empty is "no date";
 * anything else that is not a date is null.
 */
export function parseOpensAt(raw: unknown): { ok: true; value: string | null } | { ok: false } {
  const text = String(raw ?? "").trim();
  if (text === "") return { ok: true, value: null };
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) return { ok: false };
  const date = new Date(text + ":00-03:00");
  if (Number.isNaN(date.getTime())) return { ok: false };
  return { ok: true, value: date.toISOString() };
}

/**
 * The wave date as the two Spanish text fields the admin types: "día" as
 * dd/mm (or dd/mm/aaaa) and "hora" as 24-hour hh:mm, Argentina time. A
 * native datetime-local control follows the browser's language (mm/dd and
 * AM/PM on an English browser), so the form does not use one. Without a year
 * the next such day from `now` is meant. Both empty is "no date".
 */
export function parseOpensOn(dateRaw: unknown, timeRaw: unknown, now: Date = new Date()): { ok: true; value: string | null } | { ok: false } {
  const dateText = String(dateRaw ?? "").trim();
  const timeText = String(timeRaw ?? "").trim();
  if (dateText === "" && timeText === "") return { ok: true, value: null };

  const dateMatch = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(dateText);
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(timeText);
  if (!dateMatch || !timeMatch) return { ok: false };

  const day = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  if (hour > 23 || minute > 59) return { ok: false };

  const pad = (n: number) => String(n).padStart(2, "0");
  const at = (year: number): Date | null => {
    const date = new Date(`${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00-03:00`);
    if (Number.isNaN(date.getTime())) return null;
    const local = new Date(date.getTime() - 3 * 60 * 60 * 1000);
    return local.getUTCDate() === day && local.getUTCMonth() + 1 === month ? date : null;
  };

  if (dateMatch[3]) {
    const exact = at(Number(dateMatch[3]));
    return exact ? { ok: true, value: exact.toISOString() } : { ok: false };
  }
  const thisYear = new Date(now.getTime() - 3 * 60 * 60 * 1000).getUTCFullYear();
  const candidate = at(thisYear);
  if (candidate && candidate.getTime() > now.getTime()) return { ok: true, value: candidate.toISOString() };
  const next = at(thisYear + 1);
  return next ? { ok: true, value: next.toISOString() } : { ok: false };
}

/** The date a wave form carries: the day and time fields, or the older single "opens_at" value. */
export function readOpensAt(formData: FormData, now: Date = new Date()): { ok: true; value: string | null } | { ok: false } {
  if (formData.has("opens_on") || formData.has("opens_time")) return parseOpensOn(formData.get("opens_on"), formData.get("opens_time"), now);
  return parseOpensAt(formData.get("opens_at"));
}

export type CreateWaveInput = {
  name: string;
  cohortTag: string;
  size: number;
  opensAt: string | null;
};

export type WaveFormError = "name" | "tag" | "size" | "date";

export const WAVE_FORM_ERROR_MESSAGES: Record<WaveFormError, string> = {
  name: "ponele un nombre a la tanda (hasta 60 caracteres).",
  tag: "la etiqueta usa minúsculas, números y guiones (hasta 30 caracteres).",
  size: "el tamaño va de 1 a 5000.",
  date: "esa fecha no es válida. escribí el día como dd/mm y la hora como hh:mm (24 h).",
};

export function parseCreateWaveForm(formData: FormData): { ok: true; input: CreateWaveInput } | { ok: false; error: WaveFormError } {
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 1 || name.length > WAVE_NAME_MAX) return { ok: false, error: "name" };

  const cohortTag = normalizeCohortTag(formData.get("cohort_tag"));
  if (!cohortTag) return { ok: false, error: "tag" };

  const sizeText = String(formData.get("size") ?? "").trim();
  const size = /^\d+$/.test(sizeText) ? Number(sizeText) : Number.NaN;
  if (!Number.isInteger(size) || size < WAVE_SIZE_MIN || size > WAVE_SIZE_MAX) return { ok: false, error: "size" };

  const opensAt = readOpensAt(formData);
  if (!opensAt.ok) return { ok: false, error: "date" };

  return { ok: true, input: { name, cohortTag, size, opensAt: opensAt.value } };
}

/** What wait_for_wave() answers. */
export const WAIT_OUTCOMES = ["waiting", "already_member", "not_waiting", "too_many_waiting", "not_available"] as const;

export type WaitOutcome = (typeof WAIT_OUTCOMES)[number];

export function isWaitOutcome(value: unknown): value is WaitOutcome {
  return typeof value === "string" && (WAIT_OUTCOMES as readonly string[]).includes(value);
}

export const WAIT_OUTCOME_MESSAGES: Record<WaitOutcome, string> = {
  waiting: "listo, te avisamos acá cuando abra.",
  already_member: "ya sos parte de la comunidad.",
  not_waiting: "esa tanda ya no está esperando. probá abrir el link de nuevo.",
  too_many_waiting: "ya estás esperando 5 tandas. cuando abra alguna, sumate y liberás un lugar.",
  not_available: "este link ya no sirve. pedile uno nuevo a quien te invitó.",
};

/** Why a link to a wave does not work, as shown to the person holding it. */
export const WAVE_LINK_MESSAGES = {
  not_open_yet: "esta tanda todavía no abrió.",
  wave_closed: "esta tanda ya se cerró. pedile un link nuevo a quien te invitó.",
  wave_full: "esta tanda ya se llenó. pedile un link nuevo a quien te invitó.",
} as const;

export type WaveLinkReason = keyof typeof WAVE_LINK_MESSAGES;

export function isWaveLinkReason(value: unknown): value is WaveLinkReason {
  return value === "not_open_yet" || value === "wave_closed" || value === "wave_full";
}

/**
 * The only database messages (create_wave, open_wave and friends raise them
 * in es-AR) an admin sees as they are. The admin pages echo a message from the
 * URL only when it is in this list or in WAVE_FORM_ERROR_MESSAGES, so a
 * crafted link cannot put its own text on the page.
 */
export const WAVE_DATABASE_MESSAGES = [
  "ya hay 10 tandas activas. cerrá una antes de crear otra",
  "creaste muchas tandas hoy. probá de nuevo mañana",
  "ya hay una tanda con ese nombre",
  "ya abriste 3 tandas hoy. probá de nuevo mañana",
  "una tanda puede tener hasta 20 links",
  "la fecha de apertura tiene que ser futura",
  "esa tanda ya se cerró",
] as const;

/** A message from the URL if it is one we may show, else null. */
export function knownWaveMessage(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const all: readonly string[] = [...WAVE_DATABASE_MESSAGES, ...Object.values(WAVE_FORM_ERROR_MESSAGES)];
  return all.includes(raw) ? raw : null;
}
