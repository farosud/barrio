import Link from "next/link";
import { notFound } from "next/navigation";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { BottomTabBar } from "@/components/ui/bottom-tab-bar";
import { Card } from "@/components/ui/card";
import { getMemberCommunities } from "@/lib/communities/service";
import { getEventDetail } from "@/lib/events/service";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { buildCheckinPayload } from "@/lib/checkin/qr";
import { renderCheckinQrSvg } from "@/lib/checkin/render";
import { getMyCheckinStatus, getOrCreateMyCheckinToken } from "@/lib/checkin/service";
import { formatDay, formatClock } from "@/lib/time/zone";
import { isUuid } from "@/lib/events/ids";
import { LocalTimeHint } from "@/components/ui/local-time-hint";
import { CopyButton } from "@/components/ui/copy-button";

// Reads the member's session, event and own rsvp/token per request - never prerendered.
export const instant = false;

type TicketPageProps = {
  params: Promise<{ slug: string; eventId: string }>;
};

/**
 * "mi entrada" (ticket 020): the QR a going attendee shows at the door.
 * Only visible to the owner of a going RSVP - anyone else (not going,
 * waitlisted, maybe, not a member) sees a short explanation instead, no
 * QR, no token minted for them.
 */
export default async function TicketPage({ params }: TicketPageProps) {
  const { slug, eventId } = await params;
  if (!isUuid(eventId)) notFound();
  const ctx = await requireCommunityMember(slug);
  const [communities, event] = await Promise.all([
    getMemberCommunities(ctx.supabase),
    getEventDetail(ctx.supabase, eventId, ctx.userId),
  ]);

  if (!event || event.communityId !== ctx.communityId) {
    notFound();
  }

  const myRsvp = await getMyCheckinStatus(ctx.supabase, eventId, ctx.userId);
  const isGoing = myRsvp?.status === "going";

  const startDate = new Date(event.startAt);

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} currentSlug={slug} />
      <main className="flex-1 space-y-4 px-5 pt-6 pb-10">
        <header className="space-y-1">
          <p className="font-mono text-xs tracking-widest text-text-muted uppercase">mi entrada</p>
          <h1 className="text-2xl font-semibold tracking-tight lowercase">{event.title}</h1>
          <p className="text-text-muted">
            {formatDay(startDate, ctx.communityTimeZone, { weekday: "long", day: "numeric", month: "long" })} ·{" "}
            {formatClock(startDate, ctx.communityTimeZone)}
          </p>
          <LocalTimeHint startAt={event.startAt} communityTimeZone={ctx.communityTimeZone} />
        </header>

        {isGoing ? (
          <TicketCard eventId={event.id} checkedInAt={myRsvp?.checkedInAt ?? null} ctx={ctx} />
        ) : (
          <Card className="space-y-2">
            <p className="text-text-primary">necesitás estar yendo a este plan para ver tu entrada.</p>
            <Link href={`/c/${slug}/events/${eventId}`} className="text-highlight underline">
              volver al plan
            </Link>
          </Card>
        )}
      </main>

      <BottomTabBar communitySlug={slug} />
    </div>
  );
}

async function TicketCard({
  eventId,
  checkedInAt,
  ctx,
}: {
  eventId: string;
  checkedInAt: string | null;
  ctx: Awaited<ReturnType<typeof requireCommunityMember>>;
}) {
  const token = await getOrCreateMyCheckinToken(ctx.supabase, eventId);
  const payload = buildCheckinPayload(eventId, token);
  const svg = await renderCheckinQrSvg(payload);

  return (
    <Card className="space-y-4 text-center">
      {checkedInAt ? (
        <p className="text-sm text-success">
          ya hiciste check-in ·{" "}
          {formatClock(checkedInAt, ctx.communityTimeZone)}
        </p>
      ) : (
        <p className="text-sm text-text-muted">mostrá este código en la entrada</p>
      )}
      <div
        data-testid="checkin-qr"
        className="mx-auto w-full max-w-[260px] rounded-2xl bg-white p-3 [&_svg]:h-auto [&_svg]:w-full"
        // Self-generated from eventId + our own token (lib/checkin/render.ts, pure JS "qrcode") - no user input.
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      {/* The same code as the QR, as text: if the camera can't read it, quien organiza pega este código en el check-in. */}
      <div className="space-y-2">
        <p className="text-xs text-text-muted">¿no anda la cámara? pasale este código a quien organiza:</p>
        <p data-testid="checkin-code" className="font-mono text-xs break-all select-all text-text-primary">
          {payload}
        </p>
        <CopyButton text={payload} label="copiar código" copiedLabel="copiado ✓" />
      </div>
    </Card>
  );
}
