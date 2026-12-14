import Link from "next/link";
import { AuthError, AuthNotice, AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { authErrorMessage, INVITE_INVALID_MESSAGE } from "@/lib/auth/messages";
import { joinWithInviteAction, waitForWaveAction } from "@/lib/waves/actions";
import { isWaitOutcome, isWaveLinkReason, WAIT_OUTCOME_MESSAGES, WAVE_LINK_MESSAGES } from "@/lib/waves/validation";
import { SubmitButton } from "@/components/ui/submit-button";

// Looks up the invite code live on every request - never prerendered.
export const instant = false;

type InvitePageProps = {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ wait?: string; error?: string }>;
};

export default async function InvitePage({ params, searchParams }: InvitePageProps) {
  const { code } = await params;
  const { wait, error } = await searchParams;

  const supabase = await createClient();
  const [{ data }, { data: authData }] = await Promise.all([
    supabase.rpc("get_invite_preview", { invite_code: code }).single(),
    supabase.auth.getUser(),
  ]);
  const preview = data as {
    is_valid: boolean;
    reason: string | null;
    community_name: string | null;
    community_slug: string | null;
  } | null;
  const signedIn = Boolean(authData.user);
  const inviteQuery = `?invite=${encodeURIComponent(code)}`;

  if (!preview?.is_valid) {
    // Ticket 018: a link to a wave that has not opened, or that closed or filled up.
    if (isWaveLinkReason(preview?.reason)) {
      const waiting = preview.reason === "not_open_yet";
      const waitMessage = isWaitOutcome(wait) ? WAIT_OUTCOME_MESSAGES[wait] : null;
      return (
        <AuthShell
          title={waiting ? `la tanda de ${preview.community_name} todavía no abrió` : "este link no funciona"}
          subtitle={waiting ? "cuando abra, te avisamos en la app." : undefined}
        >
          {!waiting ? <AuthError message={WAVE_LINK_MESSAGES[preview.reason]} /> : null}
          {error ? <AuthError message="no pudimos anotarte. probá de nuevo." /> : null}
          {waitMessage ? <AuthNotice message={waitMessage} /> : null}
          {waiting && signedIn && wait !== "waiting" ? (
            <form action={waitForWaveAction}>
              <input type="hidden" name="code" value={code} />
              <SubmitButton variant="primary" className="w-full">
                avisarme cuando abra
              </SubmitButton>
            </form>
          ) : null}
          {waiting && !signedIn ? (
            <>
              <Link href={`/sign-up${inviteQuery}`}>
                <Button type="button" variant="primary" className="w-full">
                  crear cuenta y esperar
                </Button>
              </Link>
              <p className="text-center text-secondary text-text-secondary">
                si ya tenés cuenta, iniciá sesión y volvé a abrir este link.
              </p>
              <Link href="/sign-in">
                <Button type="button" variant="secondary" className="w-full">
                  iniciar sesión
                </Button>
              </Link>
            </>
          ) : null}
          {signedIn ? (
            <Link href="/onboarding">
              <Button type="button" variant="secondary" className="w-full">
                ir a la app
              </Button>
            </Link>
          ) : null}
        </AuthShell>
      );
    }

    return (
      <AuthShell title="este link no funciona">
        <AuthError message={INVITE_INVALID_MESSAGE} />
        {preview?.community_slug ? (
          <Link href={`/c/${preview.community_slug}/unirme`}>
            <Button type="button" variant="primary" className="w-full">
              pedir entrar a la comunidad
            </Button>
          </Link>
        ) : null}
        <Link href="/welcome">
          <Button type="button" variant="secondary" className="w-full">
            volver
          </Button>
        </Link>
      </AuthShell>
    );
  }

  // A signed-in person with a working link joins in one tap (ticket 018 needs
  // this for "ya entrás"; before it, only the sign-up path redeemed a link).
  if (signedIn) {
    return (
      <AuthShell title={`te invitaron a ${preview.community_name}`} subtitle="sumate con tu cuenta">
        {error === "unverified" ? <AuthError message="confirmá tu email para sumarte." /> : null}
        {error === "invite_capped" ? <AuthError message={authErrorMessage("invite_capped") ?? ""} /> : null}
        {error === "join_failed" ? <AuthError message="no pudimos sumarte. probá de nuevo." /> : null}
        <form action={joinWithInviteAction}>
          <input type="hidden" name="code" value={code} />
          <SubmitButton variant="primary" className="w-full">
            sumarme
          </SubmitButton>
        </form>
        <Link href="/conducta" target="_blank" className="block text-center text-secondary text-text-secondary underline">
          código de conducta
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={`te invitaron a ${preview.community_name}`} subtitle="creá tu cuenta para unirte">
      <Link href={`/sign-up${inviteQuery}`}>
        <Button type="button" variant="primary" className="w-full">
          usar email y contraseña
        </Button>
      </Link>
      <Link href={`/welcome${inviteQuery}`}>
        <Button type="button" variant="secondary" className="w-full">
          otras opciones
        </Button>
      </Link>
      <Link href="/conducta" target="_blank" className="block text-center text-secondary text-text-secondary underline">
        código de conducta
      </Link>
    </AuthShell>
  );
}
