import { describe, expect, it } from "vitest";
import { getNotificationPreferences, getNotificationSettings, setInAppPreference, setNotificationPreference, setPushPreference } from "./preferences";

type Row = { type: string; email_enabled: boolean; in_app_enabled: boolean; push_enabled?: boolean };

// The smallest stand-in for the Supabase query builder these four functions
// use: from().select().eq() resolving to rows, and from().upsert().
function fakeSupabase(rows: Row[]) {
  const upserts: { values: Record<string, unknown>; options: unknown }[] = [];
  const client = {
    from: () => ({
      select: () => ({ eq: async () => ({ data: rows, error: null }) }),
      upsert: async (values: Record<string, unknown>, options: unknown) => {
        upserts.push({ values, options });
        return { error: null };
      },
    }),
  };
  return { client: client as never, upserts };
}

describe("getNotificationPreferences (the mailer's view)", () => {
  it("defaults all five email types to on", async () => {
    const { client } = fakeSupabase([]);
    expect(await getNotificationPreferences(client, "u1")).toEqual({
      reminder: true,
      rsvp_confirmation: true,
      event_changed: true,
      event_cancelled: true,
      feedback_request: true,
    });
  });

  it("never reports an in-app-only row as an email preference", async () => {
    const { client } = fakeSupabase([
      { type: "reminder", email_enabled: false, in_app_enabled: true },
      { type: "scout_invite", email_enabled: true, in_app_enabled: false },
      { type: "plan_decision", email_enabled: true, in_app_enabled: false },
    ]);
    const prefs = await getNotificationPreferences(client, "u1");
    expect(prefs.reminder).toBe(false);
    expect(Object.keys(prefs).sort()).toEqual(
      ["event_cancelled", "event_changed", "feedback_request", "reminder", "rsvp_confirmation"].sort(),
    );
  });
});

describe("getNotificationSettings (the settings screen)", () => {
  it("defaults both switches to on, with no email switch for in-app-only types", async () => {
    const { client } = fakeSupabase([]);
    const settings = await getNotificationSettings(client, "u1");
    expect(settings.reminder).toEqual({ inApp: true, email: true, push: true });
    expect(settings.scout_invite).toEqual({ inApp: true, email: null, push: true });
    expect(settings.plan_decision).toEqual({ inApp: true, email: null, push: true });
    expect(settings.announcement).toEqual({ inApp: true, email: null, push: true });
  });

  it("reads the announcement switch (ticket 025), in-app only, and keeps it away from the mailer", async () => {
    const { client } = fakeSupabase([{ type: "announcement", email_enabled: true, in_app_enabled: false }]);
    expect((await getNotificationSettings(client, "u1")).announcement).toEqual({ inApp: false, email: null, push: true });
    expect(await getNotificationPreferences(client, "u1")).not.toHaveProperty("announcement");
  });

  it("reads each switch from its own column", async () => {
    const { client } = fakeSupabase([
      { type: "event_changed", email_enabled: false, in_app_enabled: true },
      { type: "event_cancelled", email_enabled: true, in_app_enabled: false },
      { type: "scout_invite", email_enabled: true, in_app_enabled: false },
      { type: "made_up", email_enabled: false, in_app_enabled: false },
    ]);
    const settings = await getNotificationSettings(client, "u1");
    expect(settings.event_changed).toEqual({ inApp: true, email: false, push: true });
    expect(settings.event_cancelled).toEqual({ inApp: false, email: true, push: true });
    expect(settings.scout_invite).toEqual({ inApp: false, email: null, push: true });
    expect(settings).not.toHaveProperty("made_up");
  });
});

describe("the two setters only write their own column", () => {
  it("setInAppPreference sends in_app_enabled and never email_enabled", async () => {
    const { client, upserts } = fakeSupabase([]);
    await setInAppPreference(client, "u1", "event_changed", false);
    expect(upserts).toHaveLength(1);
    expect(upserts[0].values).toMatchObject({ user_id: "u1", type: "event_changed", in_app_enabled: false });
    expect(upserts[0].values).not.toHaveProperty("email_enabled");
    expect(upserts[0].options).toEqual({ onConflict: "user_id,type" });
  });

  it("setNotificationPreference sends email_enabled and never in_app_enabled", async () => {
    const { client, upserts } = fakeSupabase([]);
    await setNotificationPreference(client, "u1", "reminder", false);
    expect(upserts[0].values).toMatchObject({ user_id: "u1", type: "reminder", email_enabled: false });
    expect(upserts[0].values).not.toHaveProperty("in_app_enabled");
  });

  it("setPushPreference (ticket 024) sends push_enabled and neither of the other two", async () => {
    const { client, upserts } = fakeSupabase([]);
    await setPushPreference(client, "u1", "announcement", false);
    expect(upserts).toHaveLength(1);
    expect(upserts[0].values).toMatchObject({ user_id: "u1", type: "announcement", push_enabled: false });
    expect(upserts[0].values).not.toHaveProperty("email_enabled");
    expect(upserts[0].values).not.toHaveProperty("in_app_enabled");
    expect(upserts[0].options).toEqual({ onConflict: "user_id,type" });
  });
});

describe("the push switch (ticket 024)", () => {
  it("is read from its own column, for every type, and a missing column value means on", async () => {
    const { client } = fakeSupabase([
      { type: "reminder", email_enabled: true, in_app_enabled: true, push_enabled: false },
      { type: "scout_invite", email_enabled: true, in_app_enabled: true, push_enabled: false },
      { type: "event_changed", email_enabled: false, in_app_enabled: false, push_enabled: true },
      { type: "plan_decision", email_enabled: true, in_app_enabled: true },
    ]);
    const settings = await getNotificationSettings(client, "u1");
    expect(settings.reminder).toEqual({ inApp: true, email: true, push: false });
    expect(settings.scout_invite).toEqual({ inApp: true, email: null, push: false });
    expect(settings.event_changed).toEqual({ inApp: false, email: false, push: true });
    expect(settings.plan_decision.push).toBe(true);
    expect(settings.announcement.push).toBe(true);
  });

  it("never changes what the mailer reads", async () => {
    const { client } = fakeSupabase([{ type: "reminder", email_enabled: true, in_app_enabled: true, push_enabled: false }]);
    expect((await getNotificationPreferences(client, "u1")).reminder).toBe(true);
  });
});
