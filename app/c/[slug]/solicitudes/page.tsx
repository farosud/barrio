import Link from "next/link";
import { BottomTabBar } from "@/components/ui/bottom-tab-bar";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { listJoinRequests } from "@/lib/communities/join";
import { approveJoinRequestAction, declineJoinRequestAction, setJoinQuestionAction } from "@/lib/communities/join-actions";
import { roleLabel } from "@/lib/communities/role-labels";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { canApprove } from "@/lib/policy";
import { formatDay } from "@/lib/time/zone";
import { SubmitButton } from "@/components/ui/submit-button";
import { BackBar } from "@/components/ui/page-header";
import { FIELD_CLASS } from "@/components/ui/field-styles";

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

  if (!canApprove(ctx.role)) {
    return (
      <div className="flex flex-1 flex-col">
        <BackBar href={`/c/${slug}/panel`} />
        <main className="flex-1 space-y-4 px-[22px] pt-2 pb-10">
          <h1 className="text-title lowercase">solicitudes</h1>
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
      <BackBar href={`/c/${slug}/panel`} />
      <main className="flex-1 space-y-4 px-[22px] pt-2 pb-10">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="text-title lowercase">solicitudes</h1>
          <p className="text-heading text-text-secondary" aria-label={`${requests.length} pendientes`}>
            {requests.length}
          </p>
        </div>

        {decided === "approved" ? <FormNotice message="listo, entró a la comunidad." /> : null}
        {decided === "declined" ? <FormNotice message="listo, no se aprobó." /> : null}
        {question === "saved" ? <FormNotice message="guardamos la pregunta." /> : null}
        {error ? <FormError message="no pudimos guardar eso. probá de nuevo." /> : null}

        {accessMode !== "request" ? (
          <p className="text-body text-text-secondary">
            esta comunidad no recibe solicitudes ahora ({accessMode === "public" ? "es pública" : "es solo con invitación"}).
          </p>
        ) : null}

        {requests.length === 0 ? (
          <EmptyState title="no hay solicitudes pendientes" description="cuando alguien pida entrar, lo ves acá para aprobarlo o rechazarlo." />
        ) : (
          <div className="space-y-3">
            {requests.map((request) => (
              <Card key={request.requestId} className="space-y-3">
                <div className="flex items-center gap-3.5">
                  <Avatar name={request.displayName ?? "?"} seed={request.requestId} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="text-heading break-words">{request.displayName ?? "alguien nuevo"}</p>
                    <p className="text-caption text-text-tertiary">
                      pidió entrar el {formatDay(request.createdAt, ctx.communityTimeZone, { day: "numeric", month: "long" })}
                    </p>
                  </div>
                </div>
                {request.answer ? <p className="rounded-2xl bg-bg-base px-4 py-3 text-body whitespace-pre-line text-text-primary">{request.answer}</p> : null}
                {request.note ? <p className="text-caption whitespace-pre-line text-text-tertiary">{request.note}</p> : null}
                <form className="grid grid-cols-2 gap-2">
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="request_id" value={request.requestId} />
                  <SubmitButton formAction={declineJoinRequestAction} variant="secondary">
                    rechazar
                  </SubmitButton>
                  <SubmitButton formAction={approveJoinRequestAction} variant="primary">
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
                <span className="text-body text-text-secondary">pregunta para quien pide entrar (opcional)</span>
                <input
                  name="question"
                  defaultValue={joinQuestion}
                  maxLength={200}
                  placeholder="ej. ¿cómo conociste la comunidad?"
                  className={FIELD_CLASS}
                />
              </label>
              <SubmitButton variant="secondary" className="w-full">
                guardar pregunta
              </SubmitButton>
            </form>
          </Card>
        ) : null}

        <Link href={`/c/${slug}`} className="flex min-h-11 items-center justify-center text-secondary text-text-secondary underline">
          volver a la semana
        </Link>
      </main>

      <BottomTabBar communitySlug={slug} />
    </div>
  );
}
