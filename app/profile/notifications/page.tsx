import { redirect } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { getNotificationSettings } from "@/lib/notifications/preferences";
import { IN_APP_PREFERENCE_LABELS, IN_APP_PREFERENCE_TYPES } from "@/lib/notifications/types";
import { toggleNotificationPreferenceAction } from "@/lib/notifications/actions";
import { PushDeviceCard } from "@/components/notifications/push-device-card";
import { DigestPreview } from "@/components/notifications/digest-preview";
import { getPublicPushConfig } from "@/lib/push/config";
import { buildDigestContent } from "@/lib/digest/content";
import { PendingSubmit } from "@/components/ui/pending-submit";
import { BackBar } from "@/components/ui/page-header";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { getMemberCommunities } from "@/lib/communities/service";

// Reads the member's session and saved preferences per request - never prerendered.
export const instant = false;

const SWITCH_CLASSNAME =
  "rounded-full px-3 py-1.5 text-sm font-medium focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none";

/**
 * /profile/notifications: the one "avisos" settings screen. Two switches
 * per type:
 * - "en la app" (ticket 021): whether that kind shows in /avisos and counts
 *   toward the unread badge. Applied when the inbox is read - the notice
 *   row itself is still written, so switching back on brings them back.
 * - "por email" (ticket 010): whether the separate, optional email step
 *   also fires for that type (see docs/reminders.md). Only the five types
 *   that have an email at all get this switch.
 * - "push" (ticket 024): whether that kind is also pushed to the devices
 *   the member opted in on (the "avisos en este dispositivo" card on top).
 *   A kind switched off in the app is never pushed either.
 */
export default async function NotificationPreferencesPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  const settings = await getNotificationSettings(supabase, data.user.id);
  // Off unless WEB_PUSH_ENABLED=true and a VAPID public key is set: the card then says so and registers nothing.
  const pushConfig = getPublicPushConfig();
  // P0G-13: computed live every time this page renders - never a stored draft.
  const digestContent = await buildDigestContent(supabase, data.user.id);
  // The tab bar's "semana" points at the member's first community, same as /profile.
  const communities = await getMemberCommunities(supabase, data.user.id);

  return (
    <div className="flex flex-1 flex-col">
      <BackBar href={"/profile"} />
      <main className="flex-1 space-y-4 px-[22px] pt-2 pb-10">
        <header className="space-y-1">
          <h1 className="text-title-2 lowercase">configurar avisos</h1>
          <p className="text-text-muted">
            elegí qué avisos querés ver en barrio y cuáles querés recibir también por email o como push en tus dispositivos.
            si apagás uno en la app, deja de aparecer en tus avisos, de contar como sin leer y de llegarte como push.
          </p>
        </header>

        <PushDeviceCard vapidPublicKey={pushConfig.vapidPublicKey} />

        <div className="space-y-3">
          {IN_APP_PREFERENCE_TYPES.map((type) => {
            const setting = settings[type];
            const label = IN_APP_PREFERENCE_LABELS[type];
            return (
              <Card key={type} className="space-y-3" data-testid={`notification-setting-${type}`}>
                <p className="text-sm text-text-primary">{label}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <form action={toggleNotificationPreferenceAction}>
                    <input type="hidden" name="type" value={type} />
                    <input type="hidden" name="channel" value="in_app" />
                    <input type="hidden" name="enabled" value={setting.inApp ? "1" : "0"} />
                    <PendingSubmit
                      aria-pressed={setting.inApp}
                      aria-label={`${label}, en la app: ${setting.inApp ? "activado" : "desactivado"}`}
                      className={`${SWITCH_CLASSNAME} ${setting.inApp ? "bg-success-surface text-success" : "bg-bg-sheet text-text-muted"}`}
                    >
                      en la app: {setting.inApp ? "activado" : "desactivado"}
                    </PendingSubmit>
                  </form>
                  {setting.email === null ? (
                    <p className="text-xs text-text-muted">sin email para este aviso</p>
                  ) : (
                    <form action={toggleNotificationPreferenceAction}>
                      <input type="hidden" name="type" value={type} />
                      <input type="hidden" name="channel" value="email" />
                      <input type="hidden" name="enabled" value={setting.email ? "1" : "0"} />
                      <PendingSubmit
                        aria-pressed={setting.email}
                        aria-label={`${label}, por email: ${setting.email ? "activado" : "desactivado"}`}
                        className={`${SWITCH_CLASSNAME} ${setting.email ? "bg-success-surface text-success" : "bg-bg-sheet text-text-muted"}`}
                      >
                        por email: {setting.email ? "activado" : "desactivado"}
                      </PendingSubmit>
                    </form>
                  )}
                  <form action={toggleNotificationPreferenceAction}>
                    <input type="hidden" name="type" value={type} />
                    <input type="hidden" name="channel" value="push" />
                    <input type="hidden" name="enabled" value={setting.push ? "1" : "0"} />
                    <PendingSubmit
                      aria-pressed={setting.push}
                      aria-label={`${label}, push: ${setting.push ? "activado" : "desactivado"}`}
                      className={`${SWITCH_CLASSNAME} ${setting.push ? "bg-success-surface text-success" : "bg-bg-sheet text-text-muted"}`}
                    >
                      push: {setting.push ? "activado" : "desactivado"}
                    </PendingSubmit>
                  </form>
                </div>
              </Card>
            );
          })}
        </div>

        <DigestPreview content={digestContent} enabled={settings.weekly_digest.inApp} />

        <div className="space-y-2 text-sm">
          <Link href="/avisos" className="block text-highlight underline">
            ver tus avisos →
          </Link>
          <Link href="/profile" className="block text-text-muted underline">
            volver a tu perfil
          </Link>
        </div>
      </main>
      <MemberTabBar active="perfil" communitySlug={communities[0]?.slug ?? null} />
    </div>
  );
}
