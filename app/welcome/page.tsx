import Link from "next/link";
import { AuthError, AuthNotice, AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { signInWithGoogleAction } from "@/lib/auth/actions";
import { authErrorMessage } from "@/lib/auth/messages";
import { isGoogleOAuthEnabled } from "@/lib/supabase/env";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads searchParams per request (auth error messages, invite carry-through) - never prerendered.
export const instant = false;

type WelcomePageProps = {
  searchParams: Promise<{ error?: string; invite?: string; account_deleted?: string }>;
};

export default async function WelcomePage({ searchParams }: WelcomePageProps) {
  const params = await searchParams;
  const invite = params.invite ? `?invite=${encodeURIComponent(params.invite)}` : "";

  return (
    <AuthShell title="bienvenido a barrio" subtitle="el calendario semanal de tu comunidad">
      <AuthError message={authErrorMessage(params.error)} />
      <AuthNotice
        message={
          params.account_deleted
            ? "pedimos eliminar tu cuenta. iniciá sesión antes de 14 días si te arrepentís y la recuperamos entera."
            : null
        }
      />

      {isGoogleOAuthEnabled() ? (
        <form action={signInWithGoogleAction}>
          <SubmitButton variant="secondary" className="w-full">
            seguir con Google
          </SubmitButton>
        </form>
      ) : null}

      <Link href={`/sign-up${invite}`} className="block">
        <Button type="button" variant="primary" className="w-full">
          usar email y contraseña
        </Button>
      </Link>

      <p className="text-center text-sm text-text-muted">
        ¿ya tenés cuenta?{" "}
        <Link href={`/sign-in${invite}`} className="text-highlight underline">
          iniciá sesión
        </Link>
      </p>
    </AuthShell>
  );
}
