// The in-app inbox's copy and link mapping (ticket 021). Pure - takes
// already-fetched rows, never fetches anything itself (see
// lib/notifications/inbox-service.ts for the reads). Argentine Spanish with
// voseo, lowercase like the rest of the app (AGENTS.md).
//
// payload, event titles and reviewer/host notes are untrusted text: they
// are only ever returned as plain strings for React to render as text, and
// the link target is built from a validated uuid and the community slug
// read from the database - never from a URL found in the payload.

export type InboxNotice = {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
};

/** The related event, as far as the member may read it (RLS) - null when it is gone or hidden from them. */
export type NoticeEvent = {
  id: string;
  title: string;
  status: string;
  communitySlug: string;
};

export type NoticeView = {
  /** One sentence saying what happened. */
  title: string;
  /** Optional second line: a note, a next step, or why there is no link. */
  detail: string | null;
  /** Where the notice leads, or null when the plan can't be opened any more. */
  href: string | null;
  linkLabel: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_NOTE_LENGTH = 280;

export const NOTICE_EVENT_UNAVAILABLE = "este plan ya no está disponible.";
export const NOTICE_EVENT_CANCELLED = "este plan se canceló.";

function clipNote(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > MAX_NOTE_LENGTH ? `${trimmed.slice(0, MAX_NOTE_LENGTH)}…` : trimmed;
}

function textField(payload: Record<string, unknown>, key: string): string | null {
  return clipNote(payload[key]);
}

/** The event a notice is about, or null when the payload has no (valid) event id. */
export function eventIdFromPayload(payload: Record<string, unknown>): string | null {
  const value = payload.event_id;
  return typeof value === "string" && UUID_PATTERN.test(value) ? value : null;
}

/**
 * The announcement an 'announcement' notice (ticket 025) points to, or null
 * for any other kind or a payload without a valid id. The payload carries
 * the id only - the text is read from event_announcements through RLS (see
 * lib/notifications/inbox-service.ts), so a block or a changed RSVP hides
 * it here the same way it does on the event page.
 */
export function announcementIdFromNotice(notice: Pick<InboxNotice, "type" | "payload">): string | null {
  if (notice.type !== "announcement") return null;
  const value = notice.payload.announcement_id;
  return typeof value === "string" && UUID_PATTERN.test(value) ? value : null;
}

/** What describeNotice() needs beyond the notice and its event. */
export type NoticeExtras = {
  /** The announcement's text as the member can read it right now, or null. */
  announcementBody?: string | null;
};

type Copy = { title: string; detail?: string | null; feedback?: boolean };

function copyFor(type: string, plan: string, payload: Record<string, unknown>, extras: NoticeExtras): Copy {
  switch (type) {
    case "announcement": {
      const text = clipNote(extras.announcementBody);
      return { title: `aviso de quien organiza ${plan}`, detail: text ? `"${text}"` : null };
    }
    case "reminder_24h":
      return { title: `falta un día para ${plan}`, detail: "si no podés ir, avisá así liberás tu lugar." };
    case "reminder_2h":
      return { title: `${plan} empieza en 2 horas` };
    case "rsvp_confirmation":
      return { title: `confirmamos tu lugar en ${plan}` };
    case "event_changed":
      return { title: `${plan} cambió`, detail: "revisá el horario y el lugar antes de ir." };
    case "event_cancelled": {
      const note = textField(payload, "note");
      return { title: `se canceló ${plan}`, detail: note ? `nota de quien organiza: ${note}` : null };
    }
    case "feedback_request":
      return { title: `¿cómo estuvo ${plan}?`, detail: "contanos en un minuto.", feedback: true };
    case "scout_invite":
      return { title: `te invitamos a ${plan}`, detail: "lo armaron para gente como vos." };
    case "plan_approved":
      return { title: `aprobaron tu plan ${plan}`, detail: "ya está publicado." };
    case "cohost_added":
      return { title: "te sumaron como coanfitrión de " + plan, detail: "ya podés editar el plan y ver quién va." };
    case "waitlist_offer":
      return { title: `se liberó un lugar en ${plan}`, detail: "tenés unas horas para decirnos. si no contestás, pasa a la próxima persona en espera." };
    case "going_confirmation_prompt":
      return { title: `¿seguís yendo a ${plan}?`, detail: "hay gente en espera - contestá así liberás tu lugar si ya no podés ir." };
    case "safety_help_request": {
      const who = textField(payload, "requester_name") ?? "alguien";
      const place = textField(payload, "place");
      return {
        title: `${who} pidió ayuda en ${plan}`,
        detail: `${place ? `lugar del plan: ${place}. ` : ""}buscá a esa persona ya. si es una emergencia, llamá al 911.`,
      };
    }
    case "going_confirmation_expired":
      return { title: `te pasamos a "quizás" en ${plan}`, detail: "no contestaste a tiempo y había gente en espera, así que le dimos tu lugar a la próxima persona." };
    case "plan_declined": {
      const reason = textField(payload, "reason");
      return { title: `no aprobaron tu plan ${plan}`, detail: reason ? `nota de quien lo revisó: ${reason}` : null };
    }
    case "plan_changes_requested": {
      const reason = textField(payload, "reason");
      return { title: `te pidieron cambios en tu plan ${plan}`, detail: reason ? `nota de quien lo revisó: ${reason}` : null };
    }
    default:
      // A kind this version of the app doesn't know yet (notifications.type is plain text).
      return { title: `tenés un aviso sobre ${plan}` };
  }
}

/**
 * Copy and link for one notice. `event` is the related event as the member
 * can read it right now, or null (deleted, hidden by a block, or a payload
 * with no event id) - in which case there is no link and the notice says so
 * instead of leading to a 404. `extras` carries what a kind needs beyond
 * that (today: an announcement's text).
 */
export function describeNotice(
  notice: Pick<InboxNotice, "type" | "payload">,
  event: NoticeEvent | null,
  extras: NoticeExtras = {},
): NoticeView {
  if (notice.type === "join_request_approved" || notice.type === "join_request_declined") {
    return describeJoinRequestNotice(notice.type, notice.payload);
  }
  if (notice.type === "wave_open") {
    return describeWaveOpenNotice(notice.payload);
  }
  if (notice.type === "weekly_digest") {
    return describeWeeklyDigestNotice(notice.payload);
  }

  const name = event?.title.trim() || textField(notice.payload, "title");
  const plan = name ? `"${name}"` : "un plan";
  const copy = copyFor(notice.type, plan, notice.payload, extras);
  const details = copy.detail ? [copy.detail] : [];

  if (!event) {
    // A cancellation already says why the plan is gone.
    if (notice.type !== "event_cancelled") details.push(NOTICE_EVENT_UNAVAILABLE);
    return { title: copy.title, detail: details.join(" ") || null, href: null, linkLabel: "ver el plan" };
  }

  const eventHref = `/c/${event.communitySlug}/events/${event.id}`;
  const cancelled = event.status === "cancelled";
  if (cancelled && notice.type !== "event_cancelled") details.push(NOTICE_EVENT_CANCELLED);

  // Feedback only makes sense for a plan that happened.
  if (copy.feedback && !cancelled) {
    return { title: copy.title, detail: details.join(" ") || null, href: `${eventHref}/feedback`, linkLabel: "dejar feedback" };
  }
  return { title: copy.title, detail: details.join(" ") || null, href: eventHref, linkLabel: "ver el plan" };
}

// Ticket 019: the join-request notices are about a community, not a plan. The
// payload (written by decide_join_request()) carries community_id,
// community_slug and community_name and nothing else - never who decided.
const COMMUNITY_SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function describeJoinRequestNotice(type: string, payload: Record<string, unknown>): NoticeView {
  const name = textField(payload, "community_name");
  const community = name ? `"${name}"` : "la comunidad";
  const rawSlug = payload.community_slug;
  const slug = typeof rawSlug === "string" && COMMUNITY_SLUG_PATTERN.test(rawSlug) ? rawSlug : null;

  if (type === "join_request_approved") {
    return {
      title: `te aprobaron en ${community}`,
      detail: "ya sos parte de la comunidad.",
      href: slug ? `/c/${slug}` : null,
      linkLabel: "ir a la comunidad",
    };
  }
  return {
    title: `no aprobaron tu solicitud en ${community}`,
    detail: "podés volver a intentar en unos días.",
    href: slug ? `/c/${slug}/unirme` : null,
    linkLabel: "ver la comunidad",
  };
}

// Ticket 018: "ya entrás". Written by open_wave() for each person who asked
// to wait; the payload has the community and the invite code they waited on -
// never who opened the wave or who was skipped. The code only ever goes into
// /invite/<code> after a strict shape check.
const INVITE_CODE_PATTERN = /^[A-Za-z0-9]{6,32}$/;

function describeWaveOpenNotice(payload: Record<string, unknown>): NoticeView {
  const name = textField(payload, "community_name");
  const community = name ? `"${name}"` : "la comunidad";
  const rawCode = payload.invite_code;
  const code = typeof rawCode === "string" && INVITE_CODE_PATTERN.test(rawCode) ? rawCode : null;

  return {
    title: `ya entrás a ${community}`,
    detail: "se abrió la tanda que estabas esperando. sumate con tu link.",
    href: code ? `/invite/${code}` : null,
    linkLabel: "sumarme",
  };
}

// P0G-13: one combined weekly digest notice per member (spec 3.10). The
// payload is written by lib/digest/job.ts - a week_href (validated below,
// same as every other payload-carried link in this file) and a `sections`
// array, one per community, each with up to 3 picks (title/reason already
// computed by the exact same feed ranking the week itself uses - nothing
// here re-derives a reason). No event id, so `event` is always null for
// this type: the link and the count below come straight from the payload,
// not from re-reading one event.
function describeWeeklyDigestNotice(payload: Record<string, unknown>): NoticeView {
  const sections = Array.isArray(payload.sections) ? (payload.sections as Record<string, unknown>[]) : [];
  const pickCount = sections.reduce((total, section) => total + (Array.isArray(section.picks) ? section.picks.length : 0), 0);
  const rawHref = payload.week_href;
  const href = typeof rawHref === "string" && COMMUNITY_SLUG_PATTERN.test(rawHref.replace(/^\/c\//, "")) ? rawHref : null;

  const title =
    pickCount > 0 ? `tu resumen semanal: ${pickCount} plan${pickCount === 1 ? "" : "es"} para vos` : "tu resumen semanal está listo";
  const detail = sections.length > 1 ? `repartido en tus ${sections.length} comunidades.` : null;

  return { title, detail, href, linkLabel: "ver la semana" };
}

/** The badge text: null for nothing unread, the number up to 9, then "9+". */
export function formatUnreadBadge(count: number): string | null {
  if (!Number.isFinite(count) || count < 1) return null;
  const whole = Math.floor(count);
  return whole > 9 ? "9+" : String(whole);
}

/** Spelled out for screen readers and headings: "1 aviso sin leer", "3 avisos sin leer". Never capped. */
export function unreadLabel(count: number): string {
  const whole = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  return whole === 1 ? "1 aviso sin leer" : `${whole} avisos sin leer`;
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "recién", "hace 5 min", "hace 3 h", "ayer", "hace 4 días", then a plain date. */
export function formatNoticeAge(createdAtIso: string, now: Date, timeZone = "America/Argentina/Mendoza"): string {
  const created = new Date(createdAtIso);
  const elapsed = now.getTime() - created.getTime();
  if (Number.isNaN(elapsed)) return "";
  if (elapsed < MINUTE) return "recién";
  if (elapsed < HOUR) return `hace ${Math.floor(elapsed / MINUTE)} min`;
  if (elapsed < DAY) return `hace ${Math.floor(elapsed / HOUR)} h`;
  if (elapsed < 2 * DAY) return "ayer";
  if (elapsed < 7 * DAY) return `hace ${Math.floor(elapsed / DAY)} días`;
  return new Intl.DateTimeFormat("es-AR", { timeZone, day: "numeric", month: "long" }).format(created);
}
