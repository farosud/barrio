import { AuthError, AuthNotice, AuthShell } from "@/components/auth/auth-shell";
import { TextField } from "@/components/ui/text-field";
import { resendCodeAction, verifyCodeAction } from "@/lib/auth/actions";
import { authErrorMessage } from "@/lib/auth/messages";
import { SubmitButton } from "@/components/ui/submit-button";
import { EMAIL_LINK_LIFETIME_MINUTES } from "@/lib/auth/email-link-lifetime";

// Reads searchParams per request (the email/invite being verified) - never prerendered.
export const instant = false;

type VerifyPageProps = {
  searchParams: Promise<{ email?: string; invite?: string; error?: string; sent?: string }>;
};

export default async function VerifyPage({ searchParams }: VerifyPageProps) {
  const params = await searchParams;
  const email = params.email ?? "";

  return (
    <AuthShell title="confirmá tu email" subtitle={email ? `te mandamos un código a ${email}` : undefined}>
      <AuthError message={authErrorMessage(params.error)} />
      <AuthNotice message={params.sent ? "te mandamos un código nuevo." : null} />

      <form action={verifyCodeAction} className="space-y-4">
        <input type="hidden" name="email" value={email} />
        {params.invite ? <input type="hidden" name="invite" value={params.invite} /> : null}

        <TextField
          label="código de 6 dígitos"
          name="code"
          type="text"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          autoComplete="one-time-code"
          required
        />
        <p className="text-xs text-text-muted">vence en {EMAIL_LINK_LIFETIME_MINUTES} minutos. también podés tocar el link del mail.</p>

        <SubmitButton variant="primary" className="w-full">
          confirmar
        </SubmitButton>
      </form>

      <form action={resendCodeAction}>
        <input type="hidden" name="email" value={email} />
        {params.invite ? <input type="hidden" name="invite" value={params.invite} /> : null}
        <SubmitButton variant="secondary" className="w-full">
          reenviar código
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
