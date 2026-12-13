import { redirect } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { getNotificationPreferences } from "@/lib/notifications/preferences";
import { NOTIFICATION_PREFERENCE_LABELS, NOTIFICATION_PREFERENCE_TYPES } from "@/lib/notifications/types";
import { toggleNotificationPreferenceAction } from "@/lib/notifications/actions";

// Reads the member's session and saved preferences per request - never prerendered.
export const instant = false;

/**
 * /profile/notifications (ticket 010): per-type email on/off. In-app
 * notifications are never gated by this - only whether the separate,
 * optional email step also fires for that type (see docs/reminders.md).
 */
export default async function NotificationPreferencesPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  const preferences = await getNotificationPreferences(supabase, data.user.id);

  return (
    <div className="flex flex-1 flex-col">
      <main className="flex-1 space-y-4 px-5 pt-10 pb-10">
        <header className="space-y-1">
          <p className="font-mono text-xs tracking-widest text-text-muted uppercase">tu perfil</p>
          <h1 className="text-2xl font-semibold tracking-tight lowercase">avisos por email</h1>
          <p className="text-text-muted">
            en barrio siempre vas a ver tus avisos acá adentro. esto es solo si también querés recibirlos por email.
          </p>
        </header>

        <div className="space-y-3">
          {NOTIFICATION_PREFERENCE_TYPES.map((type) => {
            const enabled = preferences[type];
            return (
              <Card key={type} className="flex items-center justify-between gap-4">
                <p className="text-sm text-text-primary">{NOTIFICATION_PREFERENCE_LABELS[type]}</p>
                <form action={toggleNotificationPreferenceAction}>
                  <input type="hidden" name="type" value={type} />
                  <input type="hidden" name="enabled" value={enabled ? "1" : "0"} />
                  <Button type="submit" variant="secondary">
                    {enabled ? "activado" : "desactivado"}
                  </Button>
                </form>
              </Card>
            );
          })}
        </div>

        <Link href="/profile" className="block text-sm text-text-muted underline">
          volver a tu perfil
        </Link>
      </main>
    </div>
  );
}
