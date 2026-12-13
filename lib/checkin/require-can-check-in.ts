// Ticket 020/022: the one server-side guard for every check-in-screen
// action (scan, manual check-in, undo, and ticket 022's no-show marking):
// a signed-in community member who is the plan's host, a co-host, or an
// organizer/admin (lib/policy's canCheckIn - the same set as
// manages_event() in SQL, which re-checks it again in the database).
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { getEventDetail, isEventCohost } from "@/lib/events/service";
import { canCheckIn } from "@/lib/policy";

export async function requireCanCheckIn(communitySlug: string, eventId: string) {
  const ctx = await requireCommunityMember(communitySlug);
  const event = await getEventDetail(ctx.supabase, eventId, ctx.userId);
  if (!event || event.communityId !== ctx.communityId) {
    throw new Error("no encontramos este plan.");
  }
  const isCohost = await isEventCohost(ctx.supabase, eventId, ctx.userId);
  if (!canCheckIn({ role: ctx.role, isHost: event.hostId === ctx.userId, isCohost })) {
    throw new Error("no podés hacer check-in en este plan.");
  }
  return ctx;
}
