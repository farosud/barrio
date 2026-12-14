import { AuthNotice, AuthShell } from "@/components/auth/auth-shell";
import { TextField } from "@/components/ui/text-field";
import { requestPasswordResetAction } from "@/lib/auth/actions";
import { SubmitButton } from "@/components/ui/submit-button";
import { EMAIL_LINK_LIFETIME_MINUTES } from "@/lib/auth/email-link-lifetime";

// Reads searchParams per request (the "sent" confirmation) - never prerendered.
export const instant = false;

type ForgotPasswordPageProps = {
  searchParams: Promise<{ sent?: string }>;
};

export default async function ForgotPasswordPage({ searchParams }: ForgotPasswordPageProps) {
  const params = await searchParams;

  return (
    <AuthShell title="recuperar contraseña" subtitle="te mandamos un link para elegir una nueva">
      <AuthNotice
        message={
          params.sent
            ? `si ese email tiene una cuenta, te mandamos un link. vence en ${EMAIL_LINK_LIFETIME_MINUTES} minutos.`
            : null
        }
      />

      <form action={requestPasswordResetAction} className="space-y-4">
        <TextField label="email" name="email" type="email" autoComplete="email" required />
        <SubmitButton variant="primary" className="w-full">
          mandar link
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
