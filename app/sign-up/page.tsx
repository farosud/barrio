import Link from "next/link";
import { AuthError, AuthShell } from "@/components/auth/auth-shell";
import { TextField } from "@/components/ui/text-field";
import { signUpAction } from "@/lib/auth/actions";
import { authErrorMessage } from "@/lib/auth/messages";
import { MIN_PASSWORD_LENGTH } from "@/lib/policy";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads searchParams per request (error messages, invite carry-through) - never prerendered.
export const instant = false;

type SignUpPageProps = {
  searchParams: Promise<{ error?: string; invite?: string }>;
};

export default async function SignUpPage({ searchParams }: SignUpPageProps) {
  const params = await searchParams;

  return (
    <AuthShell title="creá tu cuenta" subtitle="con tu email y una contraseña">
      <AuthError message={authErrorMessage(params.error)} />

      <form action={signUpAction} className="space-y-4">
        {params.invite ? <input type="hidden" name="invite" value={params.invite} /> : null}

        <TextField label="email" name="email" type="email" autoComplete="email" required />
        <TextField
          label="contraseña"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
        <p className="text-xs text-text-muted">mínimo {MIN_PASSWORD_LENGTH} caracteres.</p>

        <label className="flex items-start gap-2 text-sm text-text-muted">
          <input type="checkbox" name="age_confirmed" className="mt-1 size-4" required />
          <span>confirmo que tengo 18 años o más.</span>
        </label>

        <label className="flex items-start gap-2 text-sm text-text-muted">
          <input type="checkbox" name="conduct_accepted" className="mt-1 size-4" required />
          <span>
            leí y acepto el{" "}
            <Link href="/conducta" target="_blank" className="text-highlight underline">
              código de conducta
            </Link>
            .
          </span>
        </label>

        <SubmitButton variant="primary" className="w-full">
          crear cuenta
        </SubmitButton>
      </form>

      <p className="text-center text-sm text-text-muted">
        ¿ya tenés cuenta?{" "}
        <Link href="/sign-in" className="text-highlight underline">
          iniciá sesión
        </Link>
      </p>
    </AuthShell>
  );
}
