import { describe, expect, it } from "vitest";
import {
  NOTICE_EVENT_CANCELLED,
  NOTICE_EVENT_UNAVAILABLE,
  announcementIdFromNotice,
  describeNotice,
  eventIdFromPayload,
  formatNoticeAge,
  formatUnreadBadge,
  unreadLabel,
  type NoticeEvent,
} from "./inbox";

const EVENT_ID = "11111111-2222-4333-8444-555555555555";

const event: NoticeEvent = { id: EVENT_ID, title: "asado en el parque", status: "published", communitySlug: "faro-test-021" };
const EVENT_HREF = `/c/faro-test-021/events/${EVENT_ID}`;

function notice(type: string, payload: Record<string, unknown> = {}) {
  return { type, payload: { event_id: EVENT_ID, ...payload } };
}

describe("describeNotice copy per type", () => {
  it.each([
    ["reminder_24h", 'falta un día para "asado en el parque"'],
    ["reminder_2h", '"asado en el parque" empieza en 2 horas'],
    ["rsvp_confirmation", 'confirmamos tu lugar en "asado en el parque"'],
    ["event_changed", '"asado en el parque" cambió'],
    ["event_cancelled", 'se canceló "asado en el parque"'],
    ["feedback_request", '¿cómo estuvo "asado en el parque"?'],
    ["scout_invite", 'te invitamos a "asado en el parque"'],
    ["plan_approved", 'aprobaron tu plan "asado en el parque"'],
    ["plan_declined", 'no aprobaron tu plan "asado en el parque"'],
    ["plan_changes_requested", 'te pidieron cambios en tu plan "asado en el parque"'],
    ["cohost_added", 'te sumaron como coanfitrión de "asado en el parque"'],
    ["waitlist_offer", 'se liberó un lugar en "asado en el parque"'],
    ["going_confirmation_prompt", '¿seguís yendo a "asado en el parque"?'],
    ["going_confirmation_expired", 'te pasamos a "quizás" en "asado en el parque"'],
  ])("%s", (type, title) => {
    expect(describeNotice(notice(type), event).title).toBe(title);
  });

  it("safety_help_request names the person, the place and 911", () => {
    const view = describeNotice(notice("safety_help_request", { requester_name: "ana", place: "plaza independencia" }), event);
    expect(view.title).toBe('ana pidió ayuda en "asado en el parque"');
    expect(view.detail).toContain("plaza independencia");
    expect(view.detail).toContain("911");
    expect(view.href).toBe(EVENT_HREF);
    expect(describeNotice(notice("safety_help_request"), event).title).toBe('alguien pidió ayuda en "asado en el parque"');
  });

  it("is lowercase rioplatense copy for every known type", () => {
    const lowerEvent = { ...event, title: "asado" };
    for (const type of [
      "reminder_24h",
      "reminder_2h",
      "rsvp_confirmation",
      "event_changed",
      "event_cancelled",
      "feedback_request",
      "scout_invite",
      "plan_approved",
      "plan_declined",
      "plan_changes_requested",
      "cohost_added",
      "waitlist_offer",
      "going_confirmation_prompt",
      "going_confirmation_expired",
      "safety_help_request",
    ]) {
      const view = describeNotice(notice(type, { reason: "falta el cupo", note: "llueve" }), lowerEvent);
      const text = `${view.title} ${view.detail ?? ""} ${view.linkLabel}`;
      expect(text).toBe(text.toLowerCase());
    }
  });

  it("falls back to generic copy for a kind it doesn't know, still linking to the plan", () => {
    const view = describeNotice(notice("something_from_a_later_ticket"), event);
    expect(view.title).toBe('tenés un aviso sobre "asado en el parque"');
    expect(view.href).toBe(EVENT_HREF);
  });

  it("shows the reviewer's note on a declined plan and on requested changes", () => {
    expect(describeNotice(notice("plan_declined", { reason: "no corresponde para faro." }), event).detail).toBe(
      "nota de quien lo revisó: no corresponde para faro.",
    );
    expect(describeNotice(notice("plan_changes_requested", { reason: "sumá el cupo." }), event).detail).toBe(
      "nota de quien lo revisó: sumá el cupo.",
    );
  });

  it("shows the host's note on a cancellation, and no note line when there is none", () => {
    const cancelled = { ...event, status: "cancelled" };
    expect(describeNotice(notice("event_cancelled", { note: "se suspende por lluvia" }), cancelled).detail).toBe(
      "nota de quien organiza: se suspende por lluvia",
    );
    expect(describeNotice(notice("event_cancelled", { note: null }), cancelled).detail).toBeNull();
  });

  it("truncates a very long note instead of rendering all of it", () => {
    const detail = describeNotice(notice("plan_declined", { reason: "x".repeat(1000) }), event).detail ?? "";
    expect(detail.length).toBeLessThan(320);
    expect(detail.endsWith("…")).toBe(true);
  });

  it("ignores a non-string note or reason", () => {
    expect(describeNotice(notice("plan_declined", { reason: { $ne: null } }), event).detail).toBeNull();
  });
});

describe("describeNotice for a host announcement (ticket 025)", () => {
  const ANNOUNCEMENT_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const announcement = notice("announcement", { announcement_id: ANNOUNCEMENT_ID, title: "asado en el parque" });

  it("says it comes from whoever organizes the plan and links to the event page", () => {
    const view = describeNotice(announcement, event, { announcementBody: "llevá abrigo, refresca." });
    expect(view.title).toBe('aviso de quien organiza "asado en el parque"');
    expect(view.detail).toBe('"llevá abrigo, refresca."');
    expect(view.href).toBe(EVENT_HREF);
    expect(view.linkLabel).toBe("ver el plan");
  });

  it("is lowercase copy around the member's own text", () => {
    const view = describeNotice(announcement, event, { announcementBody: "hola" });
    const text = `${view.title} ${view.detail ?? ""} ${view.linkLabel}`;
    expect(text).toBe(text.toLowerCase());
  });

  it("renders without the text when the member can no longer read the announcement", () => {
    expect(describeNotice(announcement, event, { announcementBody: null }).detail).toBeNull();
    expect(describeNotice(announcement, event).detail).toBeNull();
  });

  it("never takes the text from the payload", () => {
    const withText = notice("announcement", { announcement_id: ANNOUNCEMENT_ID, body: "desde el payload", preview: "x" });
    expect(describeNotice(withText, event).detail).toBeNull();
  });

  it("shortens a long announcement in the inbox", () => {
    const detail = describeNotice(announcement, event, { announcementBody: "x".repeat(500) }).detail ?? "";
    expect(detail.length).toBeLessThan(320);
    expect(detail.endsWith('…"')).toBe(true);
  });

  it("keeps the text as plain text (markup is not interpreted here)", () => {
    const view = describeNotice(announcement, event, { announcementBody: '<img src=x onerror="alert(1)">' });
    expect(view.detail).toBe('"<img src=x onerror="alert(1)">"');
  });

  it("has no link when the plan is hidden from the member, and says so", () => {
    const view = describeNotice(announcement, null, { announcementBody: null });
    expect(view.title).toBe('aviso de quien organiza "asado en el parque"');
    expect(view.href).toBeNull();
    expect(view.detail).toBe(NOTICE_EVENT_UNAVAILABLE);
  });

  it("ignores extras on every other kind", () => {
    expect(describeNotice(notice("reminder_2h"), event, { announcementBody: "no va" }).detail).toBeNull();
  });

  it("reads the announcement id only from an announcement notice with a valid uuid", () => {
    expect(announcementIdFromNotice(announcement)).toBe(ANNOUNCEMENT_ID);
    expect(announcementIdFromNotice(notice("event_changed", { announcement_id: ANNOUNCEMENT_ID }))).toBeNull();
    expect(announcementIdFromNotice(notice("announcement", { announcement_id: "1 or 1=1" }))).toBeNull();
    expect(announcementIdFromNotice(notice("announcement"))).toBeNull();
  });
});

describe("describeNotice link mapping", () => {
  it("links to the event page inside its community", () => {
    expect(describeNotice(notice("rsvp_confirmation"), event)).toMatchObject({ href: EVENT_HREF, linkLabel: "ver el plan" });
    expect(describeNotice(notice("scout_invite"), event).href).toBe(EVENT_HREF);
    expect(describeNotice(notice("plan_approved"), event).href).toBe(EVENT_HREF);
  });

  it("links a feedback request straight to the feedback form", () => {
    expect(describeNotice(notice("feedback_request"), event)).toMatchObject({
      href: `${EVENT_HREF}/feedback`,
      linkLabel: "dejar feedback",
    });
  });

  it("has no link and says so when the event is gone or hidden from the member", () => {
    const view = describeNotice(notice("event_changed", { title: "plan que ya no está" }), null);
    expect(view.href).toBeNull();
    expect(view.title).toBe('"plan que ya no está" cambió');
    expect(view.detail).toContain(NOTICE_EVENT_UNAVAILABLE);
  });

  it("says 'un plan' when neither the event nor the payload has a title", () => {
    const view = describeNotice(notice("rsvp_confirmation"), null);
    expect(view.title).toBe("confirmamos tu lugar en un plan");
    expect(view.href).toBeNull();
    expect(view.detail).toBe(NOTICE_EVENT_UNAVAILABLE);
  });

  it("a cancellation with no readable event doesn't repeat that the plan is unavailable", () => {
    const view = describeNotice(notice("event_cancelled", { title: "juntada", note: null }), null);
    expect(view.title).toBe('se canceló "juntada"');
    expect(view.detail).toBeNull();
    expect(view.href).toBeNull();
  });

  it("marks an older notice of a plan that was cancelled since, still linking to it", () => {
    const view = describeNotice(notice("reminder_24h"), { ...event, status: "cancelled" });
    expect(view.detail).toContain(NOTICE_EVENT_CANCELLED);
    expect(view.href).toBe(EVENT_HREF);
  });

  it("sends a feedback request for a cancelled plan to the plan, not to the feedback form", () => {
    const view = describeNotice(notice("feedback_request"), { ...event, status: "cancelled" });
    expect(view.href).toBe(EVENT_HREF);
    expect(view.linkLabel).toBe("ver el plan");
  });

  it("prefers the event's current title over the one stored in the payload", () => {
    expect(describeNotice(notice("event_changed", { title: "nombre viejo" }), event).title).toBe('"asado en el parque" cambió');
  });

  it("never builds the link from anything in the payload", () => {
    const view = describeNotice(notice("rsvp_confirmation", { href: "https://evil.example", url: "javascript:alert(1)" }), event);
    expect(view.href).toBe(EVENT_HREF);
  });
});

describe("eventIdFromPayload", () => {
  it("returns a valid uuid", () => {
    expect(eventIdFromPayload({ event_id: EVENT_ID })).toBe(EVENT_ID);
  });

  it("returns null for a missing, non-string or malformed id", () => {
    expect(eventIdFromPayload({})).toBeNull();
    expect(eventIdFromPayload({ event_id: 42 })).toBeNull();
    expect(eventIdFromPayload({ event_id: "../../profile" })).toBeNull();
    expect(eventIdFromPayload({ event_id: `${EVENT_ID}/edit` })).toBeNull();
  });
});

describe("formatUnreadBadge", () => {
  it("shows nothing for zero, negative or invalid counts", () => {
    expect(formatUnreadBadge(0)).toBeNull();
    expect(formatUnreadBadge(-2)).toBeNull();
    expect(formatUnreadBadge(Number.NaN)).toBeNull();
  });

  it("shows the number up to 9", () => {
    expect(formatUnreadBadge(1)).toBe("1");
    expect(formatUnreadBadge(9)).toBe("9");
  });

  it("caps at 9+", () => {
    expect(formatUnreadBadge(10)).toBe("9+");
    expect(formatUnreadBadge(250)).toBe("9+");
  });
});

describe("unreadLabel", () => {
  it("uses the singular for one and the plural otherwise, never capped", () => {
    expect(unreadLabel(1)).toBe("1 aviso sin leer");
    expect(unreadLabel(3)).toBe("3 avisos sin leer");
    expect(unreadLabel(12)).toBe("12 avisos sin leer");
    expect(unreadLabel(0)).toBe("0 avisos sin leer");
  });
});

describe("formatNoticeAge", () => {
  const now = new Date("2026-12-13T15:00:00Z");
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  it("goes from recién to minutes, hours, ayer, days and then a date", () => {
    expect(formatNoticeAge(ago(10_000), now)).toBe("recién");
    expect(formatNoticeAge(ago(5 * MIN), now)).toBe("hace 5 min");
    expect(formatNoticeAge(ago(3 * HOUR), now)).toBe("hace 3 h");
    expect(formatNoticeAge(ago(30 * HOUR), now)).toBe("ayer");
    expect(formatNoticeAge(ago(4 * DAY), now)).toBe("hace 4 días");
    expect(formatNoticeAge("2026-11-02T15:00:00Z", now)).toBe("2 de noviembre");
  });

  it("treats a timestamp slightly in the future (clock skew) as recién", () => {
    expect(formatNoticeAge(ago(-5_000), now)).toBe("recién");
  });

  it("returns an empty string for an unparseable timestamp", () => {
    expect(formatNoticeAge("not a date", now)).toBe("");
  });
});

describe("join request notices (ticket 019)", () => {
  const payload = { community_id: "33333333-2222-4333-8444-555555555555", community_slug: "faro-test-019", community_name: "faro test 019" };

  it("links an approval to the community", () => {
    const view = describeNotice({ type: "join_request_approved", payload }, null);
    expect(view.title).toBe('te aprobaron en "faro test 019"');
    expect(view.detail).toBe("ya sos parte de la comunidad.");
    expect(view.href).toBe("/c/faro-test-019");
    expect(view.linkLabel).toBe("ir a la comunidad");
  });

  it("links a decline to the join page and never says who decided", () => {
    const view = describeNotice({ type: "join_request_declined", payload: { ...payload, decided_by: "someone" } }, null);
    expect(view.title).toBe('no aprobaron tu solicitud en "faro test 019"');
    expect(view.href).toBe("/c/faro-test-019/unirme");
    expect(JSON.stringify(view)).not.toContain("someone");
  });

  it("drops the link when the slug is not a plain slug, instead of building a path from it", () => {
    const view = describeNotice({ type: "join_request_approved", payload: { ...payload, community_slug: "../../evil" } }, null);
    expect(view.href).toBeNull();
  });

  it("falls back to generic words without a community name", () => {
    const view = describeNotice({ type: "join_request_approved", payload: { community_slug: "faro-test-019" } }, null);
    expect(view.title).toBe("te aprobaron en la comunidad");
  });
});

describe("describeNotice, wave_open (ticket 018)", () => {
  const payload = { community_id: "33333333-2222-4333-8444-555555555555", community_slug: "faro-test-018", community_name: "faro test 018", invite_code: "AB12CD34EF" };

  it("says they get in and links to the invite they waited on", () => {
    const view = describeNotice({ type: "wave_open", payload }, null);
    expect(view.title).toBe('ya entrás a "faro test 018"');
    expect(view.href).toBe("/invite/AB12CD34EF");
    expect(view.linkLabel).toBe("sumarme");
  });

  it("drops the link when the code is not a plain code, instead of building a path from it", () => {
    expect(describeNotice({ type: "wave_open", payload: { ...payload, invite_code: "../x" } }, null).href).toBeNull();
    expect(describeNotice({ type: "wave_open", payload: { ...payload, invite_code: 5 } }, null).href).toBeNull();
  });

  it("falls back to generic words without a community name", () => {
    expect(describeNotice({ type: "wave_open", payload: { invite_code: "AB12CD34EF" } }, null).title).toBe("ya entrás a la comunidad");
  });
});
