import Link from "next/link";
import { notFound } from "next/navigation";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { EmergencyNumbers } from "@/components/safety/emergency-numbers";
import { BottomTabBar } from "@/components/ui/bottom-tab-bar";
import { Card } from "@/components/ui/card";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { isCheckinWindowOpen } from "@/lib/checkin/window";
import { getMemberCommunities } from "@/lib/communities/service";
import { isUuid } from "@/lib/events/ids";
import { isHelpButtonEnabled } from "@/lib/safety/help-flag";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { getEventDetail } from "@/lib/events/service";
import { getMyRsvp } from "@/lib/rsvp/service";
import { requestEventHelpAction } from "@/lib/safety/help-actions";

// Reads the member's session, plan and own RSVP per request - never prerendered.
export const instant = false;

type AyudaPageProps = {
  params: Promise<{ slug: string; eventId: string }>;
  searchParams: Promise<{ sent?: string; error?: string }>;
};

const ERROR_MESSAGES: Record<string, string> = {
  not_going: "el aviso es para quienes dijeron que iban a este plan.",
  outside_window: "el aviso está disponible mientras el plan está pasando.",
  online: "este plan es online, no hay lugar físico al que avisar.",
  not_member: "tenés que ser parte de la comunidad.",
  not_found: "no encontramos este plan.",
  failed: "no pudimos mandar el aviso. si es una emergencia, llamá al 911.",
};

/**
 * "necesito ayuda" (spec 3.16, in-event help; minimum P0 version, in-app
 * only). 911 comes first on purpose. The button underneath tells whoever runs
 * the plan (host, co-hosts, organizers, admins) through the app - see
 * request_event_help(). Nobody is called, texted or emailed.
 */
export default async function EventHelpPage({ params, searchParams }: AyudaPageProps) {
  const { slug, eventId } = await params;
  const { sent, error } = await searchParams;
  // Hidden for now (Emi, 14 Dec 2026): 404 while HELP_BUTTON_ENABLED is not "true".
  if (!isHelpButtonEnabled()) notFound();
  if (!isUuid(eventId)) notFound();
  const ctx = await requireCommunityMember(slug);
  const [communities, event] = await Promise.all([
    getMemberCommunities(ctx.supabase),
    getEventDetail(ctx.supabase, eventId),
  ]);
  if (!event || event.communityId !== ctx.communityId) notFound();

  const myRsvp = await getMyRsvp(ctx.supabase, event.id, ctx.userId);
  const canAskForHelp =
    event.status === "published" &&
    event.locationType !== "online" &&
    myRsvp === "going" &&
    isCheckinWindowOpen({ startAt: event.startAt, endAt: event.endAt });

  const sentCount = sent === undefined ? null : Number(sent);

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} currentSlug={slug} />
      <main className="flex-1 space-y-4 px-5 pt-6 pb-10">
        <header className="space-y-1">
          <p className="font-mono text-xs tracking-widest text-text-muted uppercase">necesito ayuda</p>
          <h1 className="text-2xl font-semibold tracking-tight lowercase">{event.title}</h1>
        </header>

        <EmergencyNumbers />

        {error ? <FormError message={ERROR_MESSAGES[error] ?? ERROR_MESSAGES.failed} /> : null}

        {sentCount !== null && Number.isFinite(sentCount) ? (
          <FormNotice
            message={
              sentCount > 0
                ? `avisamos a ${sentCount} ${sentCount === 1 ? "persona" : "personas"} de quienes organizan este plan. si es una emergencia, llamá al 911 ahora.`
                : "no hay nadie más de la organización a quien avisar desde la app. si es una emergencia, llamá al 911."
            }
          />
        ) : null}

        <Card className="space-y-3" data-testid="help-notify">
          <p className="text-sm font-semibold lowercase">avisar a quienes organizan</p>
          {canAskForHelp ? (
            <>
              <p className="text-text-primary">
                les mandamos un aviso en la app con tu nombre y el lugar del plan, así saben a quién buscar. no llamamos ni
                mandamos mensajes de texto a nadie.
              </p>
              <form action={requestEventHelpAction}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="event_id" value={event.id} />
                <SubmitButton variant="primary" className="w-full">
                  necesito ayuda: avisar a quienes organizan
                </SubmitButton>
              </form>
            </>
          ) : (
            <p className="text-text-primary">
              este aviso está disponible mientras el plan está pasando, para quienes dijeron que iban y en planes con
              lugar físico.
            </p>
          )}
        </Card>

        <Link href={`/c/${slug}/events/${event.id}`} className="block text-highlight underline">
          volver al plan
        </Link>
        <Link href="/ayuda" className="block text-sm text-text-muted underline">
          más sobre ayuda y emergencias
        </Link>
      </main>

      <BottomTabBar communitySlug={slug} />
    </div>
  );
}
