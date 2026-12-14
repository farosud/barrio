import { redirect } from "next/navigation";
import { ListRow } from "@/components/ui/list-row";
import { PageHeader } from "@/components/ui/page-header";
import { Toggle } from "@/components/ui/toggle";
import { createClient } from "@/lib/supabase/server";
import { getNotificationSettings } from "@/lib/notifications/preferences";
import { IN_APP_PREFERENCE_LABELS, IN_APP_PREFERENCE_TYPES } from "@/lib/notifications/types";
import { toggleNotificationPreferenceAction } from "@/lib/notifications/actions";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { getMemberCommunities } from "@/lib/communities/service";
import { PushDeviceCard } from "@/components/notifications/push-device-card";
import { DigestPreview } from "@/components/notifications/digest-preview";
import { getPublicPushConfig } from "@/lib/push/config";
import { buildDigestContent } from "@/lib/digest/content";

// Reads the member's session and saved preferences per request - never prerendered.
export const instant = false;

type Channel = "in_app" | "email" | "push";

const CHANNELS: { channel: Channel; caption: string; name: string }[] = [
  { channel: "in_app", caption: "app", name: "en la app" },
  { channel: "email", caption: "email", name: "por email" },
  { channel: "push", caption: "push", name: "push" },
];

/**
 * /profile/notifications (mockup 15): the digest preview first, then one row
 * per kind of aviso with three real switches:
 * - "app" (ticket 021): whether that kind shows in /avisos and counts toward
 *   the unread badge. The notice row is still written, so switching back on
 *   brings them back.
 * - "email" (ticket 010): whether the separate, optional email step also fires
 *   (only five kinds have an email at all).
 * - "push" (ticket 024): whether that kind is also pushed to the devices the
 *   member opted in on ("avisos en este dispositivo" card). A kind switched
 *   off in the app is never pushed either.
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
      <main className="flex-1 space-y-8 px-[22px] pt-[max(12px,env(safe-area-inset-top))] pb-10">
        <PageHeader
          title="configurar avisos"
          subtitle="elegí qué querés ver en la app, por email o como push. si apagás uno en la app, deja de aparecer en tus avisos y de llegarte como push."
          backHref="/profile"
        />

        <DigestPreview content={digestContent} enabled={settings.weekly_digest.inApp} />

        <PushDeviceCard vapidPublicKey={pushConfig.vapidPublicKey} />

        <section aria-label="qué avisos recibís" className="space-y-1">
          <div className="flex items-end justify-end gap-2 text-[11px] text-text-muted" aria-hidden="true">
            {CHANNELS.map(({ channel, caption }) => (
              <span key={channel} className="w-[44px] text-center">
                {caption}
              </span>
            ))}
          </div>
          <ul className="divide-y divide-line">
            {IN_APP_PREFERENCE_TYPES.map((type) => {
              const setting = settings[type];
              const label = IN_APP_PREFERENCE_LABELS[type];
              const values: Record<Channel, boolean | null> = { in_app: setting.inApp, email: setting.email, push: setting.push };
              return (
                <li key={type} data-testid={`notification-setting-${type}`}>
                  <ListRow
                    title={<span className="text-[15px] font-medium">{label}</span>}
                    trailing={
                      <>
                        {CHANNELS.map(({ channel, name }) => {
                          const value = values[channel];
                          if (value === null) {
                            return (
                              <span key={channel} className="flex w-[44px] justify-center text-text-muted" aria-hidden={false}>
                                <span aria-hidden="true">–</span>
                                <span className="sr-only">sin email para este aviso</span>
                              </span>
                            );
                          }
                          return (
                            <form key={channel} action={toggleNotificationPreferenceAction}>
                              <input type="hidden" name="type" value={type} />
                              <input type="hidden" name="channel" value={channel} />
                              <input type="hidden" name="enabled" value={value ? "1" : "0"} />
                              <Toggle size="sm" checked={value} label={`${label}, ${name}`} />
                            </form>
                          );
                        })}
                      </>
                    }
                  />
                </li>
              );
            })}
          </ul>
        </section>

        <ul className="divide-y divide-line">
          <li>
            <ListRow href="/avisos" title="ver tus avisos" />
          </li>
        </ul>
      </main>
      <MemberTabBar active="perfil" communitySlug={communities[0]?.slug ?? null} />
    </div>
  );
}
