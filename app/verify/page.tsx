import { AuthError, AuthLink, AuthLinkRow, AuthNotice, AuthShell } from "@/components/auth/auth-shell";
import { TextField } from "@/components/ui/text-field";
import { ValidatedForm } from "@/components/ui/form-validation";
import { resendCodeAction, skipEmailConfirmAction, verifyCodeAction } from "@/lib/auth/actions";
import { isSkipEmailConfirmEnabled } from "@/lib/auth/skip-email-confirm-flag";
import { authErrorMessage } from "@/lib/auth/messages";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads searchParams per request (the email/invite being verified) - never prerendered.
export const instant = false;

type VerifyPageProps = {
  searchParams: Promise<{ email?: string; invite?: string; error?: string; sent?: string }>;
};

export default async function VerifyPage({ searchParams }: VerifyPageProps) {
  const params = await searchParams;
  const email = params.email ?? "";
  const invite = params.invite ? `?invite=${encodeURIComponent(params.invite)}` : "";

  return (
    <AuthShell
      title="confirmá tu email"
      subtitle={email ? `te mandamos un código de 6 dígitos a ${email}.` : "ingresá el código de 6 dígitos que te mandamos."}
      backHref={`/sign-up${invite}`}
    >
      <AuthError message={authErrorMessage(params.error)} />
      <AuthNotice message={params.sent ? "te mandamos un código nuevo." : null} />
      <ValidatedForm action={verifyCodeAction} className="space-y-4">
        <input type="hidden" name="email" value={email} />
        {params.invite ? <input type="hidden" name="invite" value={params.invite} /> : null}
        <TextField
          label="código de 6 dígitos"
          name="code"
          type="text"
          inputMode="numeric"
          pattern="[0-9]{6}"
          data-pattern-message="son 6 números."
          maxLength={6}
          autoComplete="one-time-code"
          hint="vence en 15 minutos. también podés tocar el link del mail."
          required
        />
        <SubmitButton variant="primary" className="w-full" pendingLabel="confirmando...">
          confirmar
        </SubmitButton>
      </ValidatedForm>
      <form action={resendCodeAction}>
        <input type="hidden" name="email" value={email} />
        {params.invite ? <input type="hidden" name="invite" value={params.invite} /> : null}
        <SubmitButton variant="secondary" className="w-full" pendingLabel="mandando...">
          reenviar código
        </SubmitButton>
      </form>
      {isSkipEmailConfirmEnabled() ? (
        <form action={skipEmailConfirmAction}>
          <input type="hidden" name="email" value={email} />
          {params.invite ? <input type="hidden" name="invite" value={params.invite} /> : null}
          <SubmitButton variant="tertiary" className="w-full" pendingLabel="saltando...">
            saltar verificación (modo prueba)
          </SubmitButton>
        </form>
      ) : null}
      <AuthLinkRow>
        <span>¿te equivocaste de email?</span>
        <AuthLink href={`/sign-up${invite}`}>empezar de nuevo</AuthLink>
      </AuthLinkRow>
    </AuthShell>
  );
}
