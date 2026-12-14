import { AuthError, AuthLink, AuthLinkRow, AuthShell } from "@/components/auth/auth-shell";
import { TextField } from "@/components/ui/text-field";
import { ValidatedForm } from "@/components/ui/form-validation";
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
    <AuthShell title="elegí una contraseña nueva" subtitle="la usás la próxima vez que inicies sesión.">
      <AuthError message={authErrorMessage(params.error)} />
      <ValidatedForm action={resetPasswordAction} className="space-y-4">
        <TextField
          label="contraseña nueva"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          hint={`al menos ${MIN_PASSWORD_LENGTH} caracteres.`}
          required
        />
        <SubmitButton variant="primary" className="w-full" pendingLabel="guardando...">
          guardar contraseña
        </SubmitButton>
      </ValidatedForm>
      <AuthLinkRow>
        <AuthLink href="/sign-in">volver a iniciar sesión</AuthLink>
      </AuthLinkRow>
    </AuthShell>
  );
}
