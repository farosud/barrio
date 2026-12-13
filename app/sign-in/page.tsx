import Link from "next/link";
import { AuthError, AuthNotice, AuthShell } from "@/components/auth/auth-shell";
import { TextField } from "@/components/ui/text-field";
import { signInAction } from "@/lib/auth/actions";
import { authErrorMessage } from "@/lib/auth/messages";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads searchParams per request (error/reset messages, invite carry-through) - never prerendered.
export const instant = false;

type SignInPageProps = {
  searchParams: Promise<{ error?: string; reset?: string; invite?: string }>;
};

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const params = await searchParams;

  return (
    <AuthShell title="iniciá sesión" subtitle="con tu email y contraseña">
      <AuthError message={authErrorMessage(params.error)} />
      <AuthNotice message={params.reset ? "contraseña actualizada. iniciá sesión de nuevo." : null} />

      <form action={signInAction} className="space-y-4">
        <TextField label="email" name="email" type="email" autoComplete="email" required />
        <TextField label="contraseña" name="password" type="password" autoComplete="current-password" required />

        <SubmitButton variant="primary" className="w-full">
          iniciar sesión
        </SubmitButton>
      </form>

      <p className="text-center text-sm text-text-muted">
        <Link href="/forgot-password" className="text-highlight underline">
          olvidé mi contraseña
        </Link>
      </p>

      <p className="text-center text-sm text-text-muted">
        ¿no tenés cuenta?{" "}
        <Link href={params.invite ? `/sign-up?invite=${encodeURIComponent(params.invite)}` : "/sign-up"} className="text-highlight underline">
          creá una
        </Link>
      </p>
    </AuthShell>
  );
}
