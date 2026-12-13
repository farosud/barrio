import { describe, expect, it } from "vitest";
import {
  ANNOUNCEMENT_EMPTY_MESSAGE,
  ANNOUNCEMENT_FAILED_MESSAGE,
  ANNOUNCEMENT_LIMIT_MESSAGE,
  ANNOUNCEMENT_MAX_LENGTH,
  ANNOUNCEMENT_TOO_LONG_MESSAGE,
  ANNOUNCEMENTS_PER_EVENT_PER_DAY,
  announcementAuthorName,
  announcementClosedReason,
  announcementErrorMessage,
  announcementLength,
  announcementSentMessage,
  announcementsRemainingLabel,
  validateAnnouncementBody,
} from "./validation";

describe("validateAnnouncementBody", () => {
  it("keeps the limits the ticket and the SQL function use", () => {
    expect(ANNOUNCEMENT_MAX_LENGTH).toBe(500);
    expect(ANNOUNCEMENTS_PER_EVENT_PER_DAY).toBe(3);
  });

  it("trims the text", () => {
    expect(validateAnnouncementBody("  llevá abrigo \n")).toEqual({ ok: true, body: "llevá abrigo" });
  });

  it("rejects an empty or whitespace-only text", () => {
    expect(validateAnnouncementBody("")).toEqual({ ok: false, message: ANNOUNCEMENT_EMPTY_MESSAGE });
    expect(validateAnnouncementBody(" \n\t ")).toEqual({ ok: false, message: ANNOUNCEMENT_EMPTY_MESSAGE });
  });

  it("rejects anything that is not a string", () => {
    expect(validateAnnouncementBody(null)).toEqual({ ok: false, message: ANNOUNCEMENT_EMPTY_MESSAGE });
    expect(validateAnnouncementBody({ body: "hola" })).toEqual({ ok: false, message: ANNOUNCEMENT_EMPTY_MESSAGE });
  });

  it("accepts exactly 500 characters and rejects 501", () => {
    expect(validateAnnouncementBody("a".repeat(500))).toEqual({ ok: true, body: "a".repeat(500) });
    expect(validateAnnouncementBody("a".repeat(501))).toEqual({ ok: false, message: ANNOUNCEMENT_TOO_LONG_MESSAGE });
  });

  it("measures the length after trimming", () => {
    expect(validateAnnouncementBody(`   ${"a".repeat(500)}   `).ok).toBe(true);
  });

  it("counts an emoji as one character, like Postgres char_length does", () => {
    expect(announcementLength("🔥")).toBe(1);
    expect(validateAnnouncementBody("🔥".repeat(500)).ok).toBe(true);
    expect(validateAnnouncementBody("🔥".repeat(501)).ok).toBe(false);
  });

  it("counts for the counter the same way it validates", () => {
    expect(announcementLength("  hola  ")).toBe(4);
    expect(announcementLength("   ")).toBe(0);
  });
});

describe("announcementClosedReason", () => {
  const now = new Date("2026-12-20T18:00:00Z");
  const future = { startAt: "2026-12-21T18:00:00Z", endAt: null };

  it("is open for a published plan that has not ended", () => {
    expect(announcementClosedReason({ status: "published", ...future }, now)).toBeNull();
  });

  it("stays open while the plan is happening", () => {
    expect(announcementClosedReason({ status: "published", startAt: "2026-12-20T17:00:00Z", endAt: null }, now)).toBeNull();
  });

  it("refuses a cancelled plan", () => {
    expect(announcementClosedReason({ status: "cancelled", ...future }, now)).toContain("se canceló");
  });

  it("refuses a plan that is not published yet", () => {
    expect(announcementClosedReason({ status: "pending_approval", ...future }, now)).toContain("todavía no está publicado");
    expect(announcementClosedReason({ status: "rejected", ...future }, now)).toContain("todavía no está publicado");
  });

  it("refuses a plan that ended (end_at, or 3 hours after it started)", () => {
    expect(
      announcementClosedReason({ status: "published", startAt: "2026-12-20T10:00:00Z", endAt: "2026-12-20T17:59:00Z" }, now),
    ).toContain("ya terminó");
    expect(announcementClosedReason({ status: "published", startAt: "2026-12-20T14:59:00Z", endAt: null }, now)).toContain(
      "ya terminó",
    );
  });
});

describe("announcement copy", () => {
  it("says how many announcements are left, in rioplatense", () => {
    expect(announcementsRemainingLabel(3)).toBe("te quedan 3 avisos para este plan en las próximas 24 horas.");
    expect(announcementsRemainingLabel(1)).toBe("te queda 1 aviso para este plan en las próximas 24 horas.");
    expect(announcementsRemainingLabel(0)).toContain("ya se mandaron los 3 avisos de hoy");
    expect(announcementsRemainingLabel(-2)).toBe(announcementsRemainingLabel(0));
    expect(announcementsRemainingLabel(Number.NaN)).toBe(announcementsRemainingLabel(0));
  });

  it("says how many people were told", () => {
    expect(announcementSentMessage(0)).toContain("todavía no hay invitados");
    expect(announcementSentMessage(1)).toBe("listo, le avisamos a 1 persona.");
    expect(announcementSentMessage(7)).toBe("listo, les avisamos a 7 personas.");
  });

  it("maps the SQL function's refusals to the form's messages", () => {
    expect(announcementErrorMessage("ya se mandaron 3 avisos por este plan en las últimas 24 horas. probá más tarde")).toBe(
      ANNOUNCEMENT_LIMIT_MESSAGE,
    );
    expect(announcementErrorMessage("solo quien organiza este plan puede avisar a los invitados")).toContain(
      "solo quien organiza",
    );
    expect(announcementErrorMessage("este plan se canceló, ya no se pueden mandar avisos")).toContain("se canceló");
    expect(announcementErrorMessage("el aviso puede tener hasta 500 caracteres")).toBe(ANNOUNCEMENT_TOO_LONG_MESSAGE);
  });

  it("never passes an unknown database error through to the page", () => {
    expect(announcementErrorMessage('relation "event_announcements" does not exist')).toBe(ANNOUNCEMENT_FAILED_MESSAGE);
    expect(announcementErrorMessage(null)).toBe(ANNOUNCEMENT_FAILED_MESSAGE);
  });

  it("is lowercase", () => {
    for (const text of [
      announcementsRemainingLabel(0),
      announcementsRemainingLabel(2),
      announcementSentMessage(0),
      announcementSentMessage(3),
      announcementErrorMessage(null),
      ANNOUNCEMENT_EMPTY_MESSAGE,
      ANNOUNCEMENT_TOO_LONG_MESSAGE,
      ANNOUNCEMENT_LIMIT_MESSAGE,
    ]) {
      expect(text).toBe(text.toLowerCase());
    }
  });

  it("shows the author's first name only, with a neutral fallback", () => {
    expect(announcementAuthorName("Host Demo")).toBe("Host");
    expect(announcementAuthorName("  Ana María  Pérez")).toBe("Ana");
    expect(announcementAuthorName("")).toBe("quien organiza");
    expect(announcementAuthorName(null)).toBe("quien organiza");
    expect(announcementAuthorName(undefined)).toBe("quien organiza");
  });
});
