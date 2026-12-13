import { AuthError, AuthShell } from "@/components/auth/auth-shell";
import { TextField } from "@/components/ui/text-field";
import { resetPasswordAction } from "@/lib/auth/actions";
import { authErrorMessage } from "@/lib/auth/messages";
import { MIN_PASSWORD_LENGTH } from "@/lib/policy";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads searchParams per request (error messages) - never prerendered.
export const instant = false;

type ResetPasswordPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const params = await searchParams;

  return (
    <AuthShell title="elegí una contraseña nueva">
      <AuthError message={authErrorMessage(params.error)} />

      <form action={resetPasswordAction} className="space-y-4">
        <TextField
          label="contraseña nueva"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
        <p className="text-xs text-text-muted">mínimo {MIN_PASSWORD_LENGTH} caracteres.</p>

        <SubmitButton variant="primary" className="w-full">
          guardar contraseña
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
