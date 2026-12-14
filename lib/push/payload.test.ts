import { describe, expect, it } from "vitest";
import { describeNotice } from "@/lib/notifications/inbox";
import { PUSH_BODY_MAX_LENGTH, buildPushPayload } from "./payload";
import { pendingPush } from "./testing";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const event = { id: EVENT_ID, title: "asado de prueba", status: "published", communitySlug: "faro-test-024" };

describe("buildPushPayload", () => {
  it("uses the inbox's own title, links to the plan and tags with the notice id", () => {
    const pending = pendingPush({ type: "event_changed" });
    expect(buildPushPayload(pending)).toEqual({
      title: "barrio",
      body: '"asado de prueba" cambió',
      url: `/c/faro-test-024/events/${EVENT_ID}`,
      tag: pending.notificationId,
    });
  });

  it("says the same thing as /avisos for every kind", () => {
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
      "announcement",
      "a_kind_from_the_future",
    ]) {
      const payload = { event_id: EVENT_ID, title: "asado de prueba" };
      expect(buildPushPayload(pendingPush({ type, payload })).body, type).toBe(describeNotice({ type, payload }, event).title);
    }
  });

  it("links a feedback request to the feedback form, like the inbox", () => {
    expect(buildPushPayload(pendingPush({ type: "feedback_request" })).url).toBe(`/c/faro-test-024/events/${EVENT_ID}/feedback`);
  });

  it("links to /avisos when the member cannot read the event, and still names the plan from the notice", () => {
    const payload = buildPushPayload(pendingPush({ type: "event_cancelled", event: null }));
    expect(payload.url).toBe("/avisos");
    expect(payload.body).toBe('se canceló "asado de prueba"');
  });

  it("falls back to generic copy when there is no plan name at all", () => {
    const payload = buildPushPayload(pendingPush({ type: "reminder_2h", payload: {}, event: null }));
    expect(payload).toMatchObject({ body: "un plan empieza en 2 horas", url: "/avisos" });
  });

  it("never carries notes or reasons: those stay in the inbox", () => {
    const declined = buildPushPayload(
      pendingPush({ type: "plan_declined", payload: { event_id: EVENT_ID, title: "taller", reason: "motivo privado del revisor" } }),
    );
    const cancelled = buildPushPayload(
      pendingPush({ type: "event_cancelled", payload: { event_id: EVENT_ID, title: "asado", note: "nota privada de quien organiza" } }),
    );
    expect(JSON.stringify(declined)).not.toContain("motivo privado");
    expect(JSON.stringify(cancelled)).not.toContain("nota privada");
  });

  it("an announcement is generic: the text is not in the notice and not in the push", () => {
    const payload = buildPushPayload(
      pendingPush({
        type: "announcement",
        payload: { event_id: EVENT_ID, title: "asado de prueba", announcement_id: "22222222-2222-4222-8222-222222222222", body: "no debería viajar" },
      }),
    );
    expect(payload.body).toBe('aviso de quien organiza "asado de prueba"');
    expect(JSON.stringify(payload)).not.toContain("no debería viajar");
  });

  it("holds only title, body, url and tag - no ids of people, no endpoint, no keys", () => {
    const payload = buildPushPayload(pendingPush());
    expect(Object.keys(payload).sort()).toEqual(["body", "tag", "title", "url"]);
    const text = JSON.stringify(payload);
    expect(text).not.toContain("user-1");
    expect(text).not.toContain("push.invalid");
    expect(text).not.toContain("p256dh-key");
    expect(text).not.toContain("auth-key");
  });

  it("keeps the body short and on one line", () => {
    const long = `plan ${"muy ".repeat(80)}largo\ncon salto`;
    const payload = buildPushPayload(pendingPush({ event: { ...event, title: long } }));
    expect(payload.body.length).toBeLessThanOrEqual(PUSH_BODY_MAX_LENGTH);
    expect(payload.body.endsWith("…")).toBe(true);
    expect(payload.body).not.toContain("\n");
  });

  it("never takes the link from the payload", () => {
    const payload = buildPushPayload(
      pendingPush({ payload: { event_id: EVENT_ID, title: "asado", url: "https://evil.example.test", href: "//evil.example.test" } }),
    );
    expect(payload.url).toBe(`/c/faro-test-024/events/${EVENT_ID}`);
  });
});
