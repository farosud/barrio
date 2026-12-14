import { AuthLink, AuthLinkRow, AuthNotice, AuthShell } from "@/components/auth/auth-shell";
import { TextField } from "@/components/ui/text-field";
import { ValidatedForm } from "@/components/ui/form-validation";
import { requestPasswordResetAction } from "@/lib/auth/actions";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads searchParams per request (the "sent" confirmation) - never prerendered.
export const instant = false;

type ForgotPasswordPageProps = {
  searchParams: Promise<{ sent?: string }>;
};

export default async function ForgotPasswordPage({ searchParams }: ForgotPasswordPageProps) {
  const params = await searchParams;

  return (
    <AuthShell title="recuperá tu contraseña" subtitle="poné tu email y te mandamos un link para elegir una nueva." backHref="/sign-in">
      <AuthNotice
        message={params.sent ? "si ese email tiene una cuenta, te mandamos un link. vence en 15 minutos." : null}
      />
      <ValidatedForm action={requestPasswordResetAction} className="space-y-4">
        <TextField label="email" name="email" type="email" autoComplete="email" required />
        <SubmitButton variant="primary" className="w-full" pendingLabel="mandando...">
          mandar link
        </SubmitButton>
      </ValidatedForm>
      <AuthLinkRow>
        <AuthLink href="/sign-in">volver a iniciar sesión</AuthLink>
      </AuthLinkRow>
    </AuthShell>
  );
}
