import Link from "next/link";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { BottomTabBar } from "@/components/ui/bottom-tab-bar";
import { Card } from "@/components/ui/card";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { listJoinRequests } from "@/lib/communities/join";
import { approveJoinRequestAction, declineJoinRequestAction, setJoinQuestionAction } from "@/lib/communities/join-actions";
import { roleLabel } from "@/lib/communities/role-labels";
import { getMemberCommunities } from "@/lib/communities/service";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { canApprove } from "@/lib/policy";
import { formatDay } from "@/lib/time/zone";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads the member's session, role and the pending requests per request - never prerendered.
export const instant = false;

type JoinRequestsPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ decided?: string; error?: string; question?: string }>;
};

/**
 * Ticket 019's minimal request queue: pending join requests for organizers
 * and admins, with approve and decline. Ticket 023 builds the proper panels;
 * this page is deliberately small and linkable (/c/[slug]/solicitudes).
 * The database leaves out anyone the viewer has a block with.
 */
export default async function JoinRequestsPage({ params, searchParams }: JoinRequestsPageProps) {
  const { slug } = await params;
  const { decided, error, question } = await searchParams;
  const ctx = await requireCommunityMember(slug);
  const communities = await getMemberCommunities(ctx.supabase);

  if (!canApprove(ctx.role)) {
    return (
      <div className="flex flex-1 flex-col">
        <CommunitySwitcher communities={communities} currentSlug={slug} />
        <main className="flex-1 space-y-4 px-5 pt-2 pb-10">
          <h1 className="text-2xl font-semibold tracking-tight lowercase">solicitudes</h1>
          <Card>
            <p className="text-text-primary">
              las solicitudes son solo para organizadores y admins. ahora sos {roleLabel(ctx.role)}.
            </p>
          </Card>
        </main>
        <BottomTabBar communitySlug={slug} />
      </div>
    );
  }

  const [requests, communityRow] = await Promise.all([
    listJoinRequests(ctx.supabase, ctx.communityId),
    ctx.supabase.from("communities").select("access_mode, join_question").eq("id", ctx.communityId).maybeSingle(),
  ]);
  const accessMode = communityRow.data?.access_mode as string | undefined;
  const joinQuestion = (communityRow.data?.join_question as string | null | undefined) ?? "";

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} currentSlug={slug} />
      <main className="flex-1 space-y-4 px-5 pt-2 pb-10">
        <div className="flex items-baseline justify-between">
          <h1 className="text-2xl font-semibold tracking-tight lowercase">solicitudes</h1>
          <p className="text-text-muted">{requests.length}</p>
        </div>

        {decided === "approved" ? <FormNotice message="listo, entró a la comunidad." /> : null}
        {decided === "declined" ? <FormNotice message="listo, no se aprobó." /> : null}
        {question === "saved" ? <FormNotice message="guardamos la pregunta." /> : null}
        {error ? <FormError message="no pudimos guardar eso. probá de nuevo." /> : null}

        {accessMode !== "request" ? (
          <p className="text-sm text-text-muted">
            esta comunidad no recibe solicitudes ahora ({accessMode === "public" ? "es pública" : "es solo con invitación"}).
          </p>
        ) : null}

        {requests.length === 0 ? (
          <p className="text-text-muted">no hay solicitudes pendientes.</p>
        ) : (
          <div className="space-y-3">
            {requests.map((request) => (
              <Card key={request.requestId} className="space-y-3">
                <div>
                  <p className="text-lg font-medium">{request.displayName ?? "alguien nuevo"}</p>
                  <p className="text-sm text-text-muted">
                    {formatDay(request.createdAt, ctx.communityTimeZone, { day: "numeric", month: "long" })}
                  </p>
                </div>
                {request.answer ? <p className="text-sm text-text-primary whitespace-pre-line">{request.answer}</p> : null}
                {request.note ? <p className="text-sm text-text-muted whitespace-pre-line">{request.note}</p> : null}
                <form className="flex gap-2">
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="request_id" value={request.requestId} />
                  <SubmitButton formAction={declineJoinRequestAction} variant="secondary" className="flex-1">
                    rechazar
                  </SubmitButton>
                  <SubmitButton formAction={approveJoinRequestAction} variant="primary" className="flex-1">
                    aprobar
                  </SubmitButton>
                </form>
              </Card>
            ))}
          </div>
        )}

        {ctx.role === "admin" ? (
          <Card className="space-y-2">
            <form action={setJoinQuestionAction} className="space-y-2">
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="community_id" value={ctx.communityId} />
              <label className="block space-y-1.5">
                <span className="text-sm text-text-muted">pregunta para quien pide entrar (opcional)</span>
                <input
                  name="question"
                  defaultValue={joinQuestion}
                  maxLength={200}
                  placeholder="ej. ¿cómo conociste la comunidad?"
                  className="h-12 w-full rounded-xl border border-white/10 bg-bg-sheet px-4 text-text-primary placeholder:text-text-muted/60"
                />
              </label>
              <SubmitButton variant="secondary" className="w-full">
                guardar pregunta
              </SubmitButton>
            </form>
          </Card>
        ) : null}

        <Link href={`/c/${slug}`} className="block text-center text-sm text-text-muted underline">
          volver a la semana
        </Link>
      </main>

      <BottomTabBar communitySlug={slug} />
    </div>
  );
}
