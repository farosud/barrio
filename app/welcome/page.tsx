import Link from "next/link";
import { AuthError, AuthNotice } from "@/components/auth/auth-shell";
import { WelcomeScene } from "@/components/auth/welcome-scene";
import { ButtonLink } from "@/components/ui/button-link";
import { SubmitButton } from "@/components/ui/submit-button";
import { signInWithGoogleAction } from "@/lib/auth/actions";
import { authErrorMessage } from "@/lib/auth/messages";
import { isGoogleOAuthEnabled } from "@/lib/supabase/env";

// Reads searchParams per request (auth error messages, invite carry-through) - never prerendered.
export const instant = false;

type WelcomePageProps = {
  searchParams: Promise<{ error?: string; invite?: string; account_deleted?: string }>;
};

/** Mockup 01: full-bleed warm scene, a big lowercase promise, one white pill and one charcoal pill. */
export default async function WelcomePage({ searchParams }: WelcomePageProps) {
  const params = await searchParams;
  const invite = params.invite ? `?invite=${encodeURIComponent(params.invite)}` : "";
  const google = isGoogleOAuthEnabled();

  return (
    <div className="relative flex min-h-dvh flex-1 flex-col overflow-hidden">
      <WelcomeScene />
      <div className="relative flex flex-1 flex-col px-[22px] pt-[max(20px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))]">
        <p className="text-[22px] font-semibold tracking-[-0.03em] lowercase">barrio</p>

        <div className="mt-auto space-y-6">
          <div className="space-y-4">
            <AuthError message={authErrorMessage(params.error)} />
            <AuthNotice
              message={
                params.account_deleted
                  ? "pedimos eliminar tu cuenta. iniciá sesión antes de 14 días si te arrepentís y la recuperamos entera."
                  : null
              }
            />
            <h1 className="text-[44px] leading-[1.02] font-semibold tracking-[-0.035em] lowercase">
              tu comunidad, fuera de la pantalla
            </h1>
            <p className="text-body text-text-sub">
              planes reales con gente que ya conocés, y con la que todavía no. sin feed infinito.
            </p>
          </div>

          <div className="space-y-3">
            {google ? (
              <form action={signInWithGoogleAction}>
                <SubmitButton variant="primary" className="w-full">
                  <GoogleMark />
                  seguir con Google
                </SubmitButton>
              </form>
            ) : null}
            <ButtonLink href={`/sign-up${invite}`} variant={google ? "secondary" : "primary"} className="w-full">
              usar email y contraseña
            </ButtonLink>
            <p className="flex min-h-11 flex-wrap items-center justify-center gap-x-1.5 text-center text-[15px] text-text-sub">
              {params.invite ? <span>tenés una invitación guardada ·</span> : null}
              <span>¿ya tenés cuenta?</span>
              <Link href={`/sign-in${invite}`} className="inline-flex min-h-11 items-center font-semibold text-text-primary underline-offset-4 hover:underline">
                iniciá sesión
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
      <path d="M21.35 11.1H12v3.2h5.35c-.5 2.4-2.5 3.8-5.35 3.8a5.9 5.9 0 1 1 0-11.8c1.5 0 2.8.55 3.8 1.45l2.3-2.3A9.1 9.1 0 0 0 12 3a9 9 0 1 0 0 18c5.2 0 8.6-3.65 8.6-8.8 0-.6-.05-1.05-.15-1.1z" />
    </svg>
  );
}
