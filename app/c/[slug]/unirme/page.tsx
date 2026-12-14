import Link from "next/link";
import { redirect } from "next/navigation";
import { CommunityRules } from "@/components/communities/community-rules";
import { AuthShell } from "@/components/auth/auth-shell";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { getCommunityLanding } from "@/lib/communities/join";
import { joinPublicAction, requestToJoinAction } from "@/lib/communities/join-actions";
import { isRequestOutcome, JOIN_OUTCOME_MESSAGES, REQUEST_OUTCOME_MESSAGES } from "@/lib/communities/join-validation";
import { createClient } from "@/lib/supabase/server";
import { SubmitButton } from "@/components/ui/submit-button";
import { blockedMessage } from "@/lib/communities/blocked-copy";
import { getMyRemovals, getMySuspensions } from "@/lib/panel/service";
import { DEFAULT_TIME_ZONE, formatDay } from "@/lib/time/zone";

// Reads the member's session and the community's landing per request - never prerendered.
export const instant = false;

type JoinPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ outcome?: string; joined?: string; error?: string }>;
};

/**
 * Ticket 019's community landing for someone who isn't a member yet:
 * a public community has a "sumarme" button (join_public_community, ticket
 * 017), a request community has the short request form, and either shows the
 * stored rules. An invite-only community is not found here, same as an
 * unknown slug. A member is sent straight to the community.
 */
export default async function JoinCommunityPage({ params, searchParams }: JoinPageProps) {
  const { slug } = await params;
  const { outcome, joined, error } = await searchParams;

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  // A suspended or removed person is not a member for the database, so they would otherwise see the
  // plain "sumarme" page below. Say what happened instead. (Invite-only communities hide their landing
  // from non-members, so this has to come first.)
  const [suspensions, removals] = await Promise.all([getMySuspensions(supabase), getMyRemovals(supabase)]);
  const removal = removals.find((item) => item.communitySlug === slug);
  const suspension = suspensions.find((item) => item.communitySlug === slug);
  if (removal || suspension) {
    const kind = removal ? "removed" : "suspended";
    const name = (removal ?? suspension)?.communityName ?? slug;
    const until = suspension ? formatDay(suspension.suspendedUntil, DEFAULT_TIME_ZONE, { day: "numeric", month: "long" }) : undefined;
    return (
      <AuthShell title={name} subtitle={removal ? "ya no formás parte" : "acceso suspendido"}>
        <p role="status" className="text-text-primary" data-testid="blocked-member-message">
          {blockedMessage(kind, name, until)}
        </p>
        <Link href="/" className="block text-center text-secondary text-text-secondary underline">
          volver
        </Link>
      </AuthShell>
    );
  }

  const landing = await getCommunityLanding(supabase, slug);
  if (!landing) {
    // Nothing visible under this slug: same as before this page existed.
    redirect("/onboarding");
  }
  if (landing.isMember) redirect(`/c/${slug}`);

  const { data: userRow } = await supabase.from("users").select("email_verified_at").eq("id", data.user.id).single();
  const verified = Boolean(userRow?.email_verified_at);

  const outcomeMessage = outcome && isRequestOutcome(outcome) && outcome !== "requested" ? REQUEST_OUTCOME_MESSAGES[outcome] : null;
  const joinedMessage =
    joined === "request_required" || joined === "invite_only" || joined === "not_found" ? JOIN_OUTCOME_MESSAGES[joined] : null;
  const errorMessage = error ? "no pudimos hacer eso. probá de nuevo." : null;
  const justRequested = outcome === "requested";
  const pending = landing.requestStatus === "pending" || justRequested;

  return (
    <AuthShell title={landing.name} subtitle={landing.accessMode === "public" ? "comunidad pública" : "entrás con solicitud"}>
      <FormError message={outcomeMessage ?? joinedMessage ?? errorMessage} />
      {justRequested ? <FormNotice message={REQUEST_OUTCOME_MESSAGES.requested} /> : null}

      <CommunityRules rules={landing.rules} defaultOpen />

      {!verified ? (
        <p className="text-secondary text-text-secondary">confirmá tu email para sumarte o pedir entrar.</p>
      ) : landing.accessMode === "public" ? (
        <form action={joinPublicAction}>
          <input type="hidden" name="slug" value={slug} />
          <SubmitButton variant="primary" className="w-full">
            sumarme
          </SubmitButton>
        </form>
      ) : pending ? (
        <p role="status" className="text-secondary text-text-primary">
          tu solicitud está en revisión. te avisamos cuando respondan.
        </p>
      ) : (
        <form action={requestToJoinAction} className="space-y-3">
          <input type="hidden" name="slug" value={slug} />
          {landing.requestStatus === "declined" ? (
            <p className="text-secondary text-text-secondary">tu solicitud anterior no se aprobó. si pasó una semana, podés volver a intentar.</p>
          ) : null}
          {landing.joinQuestion ? (
            <label className="block space-y-1.5">
              <span className="text-secondary text-text-primary">{landing.joinQuestion}</span>
              <textarea
                name="answer"
                maxLength={500}
                rows={3}
                aria-label="tu respuesta"
                className="w-full rounded-xl border border-white/10 bg-bg-sheet px-3 py-2 text-body text-text-primary placeholder:text-text-tertiary"
              />
            </label>
          ) : null}
          <label className="block space-y-1.5">
            <span className="text-secondary text-text-secondary">algo para los organizadores (opcional)</span>
            <textarea
              name="note"
              maxLength={500}
              rows={2}
              aria-label="nota para los organizadores"
              className="w-full rounded-xl border border-white/10 bg-bg-sheet px-3 py-2 text-body text-text-primary placeholder:text-text-tertiary"
            />
          </label>
          <SubmitButton variant="primary" className="w-full">
            pedir entrar
          </SubmitButton>
        </form>
      )}

      <Link href="/" className="block text-center text-secondary text-text-secondary underline">
        volver
      </Link>
    </AuthShell>
  );
}
