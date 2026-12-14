import { AuthError, AuthLink, AuthLinkRow, AuthShell } from "@/components/auth/auth-shell";
import { TextField } from "@/components/ui/text-field";
import { FieldError, ValidatedForm } from "@/components/ui/form-validation";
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
    <AuthShell title="creá tu cuenta" subtitle="con tu email y una contraseña." backHref={params.invite ? `/welcome?invite=${encodeURIComponent(params.invite)}` : "/welcome"}>
      <AuthError message={authErrorMessage(params.error)} />
      <ValidatedForm action={signUpAction} className="space-y-4">
        {params.invite ? <input type="hidden" name="invite" value={params.invite} /> : null}
        <TextField label="email" name="email" type="email" autoComplete="email" required />
        <TextField
          label="contraseña"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          hint={`al menos ${MIN_PASSWORD_LENGTH} caracteres.`}
          required
        />
        <div className="space-y-1 pt-1">
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-secondary text-text-secondary">
            <input type="checkbox" name="age_confirmed" required />
            <span>confirmo que tengo 18 años o más.</span>
          </label>
          <FieldError name="age_confirmed" />
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-secondary text-text-secondary">
            <input type="checkbox" name="conduct_accepted" required />
            <span>
              leí y acepto el{" "}
              <a href="/conducta" target="_blank" rel="noopener" className="font-semibold text-text-primary underline underline-offset-4">
                código de conducta
              </a>
              .
            </span>
          </label>
          <FieldError name="conduct_accepted" />
        </div>
        <SubmitButton variant="primary" className="w-full" pendingLabel="creando...">
          crear cuenta
        </SubmitButton>
      </ValidatedForm>
      <AuthLinkRow>
        <span>¿ya tenés cuenta?</span>
        <AuthLink href={params.invite ? `/sign-in?invite=${encodeURIComponent(params.invite)}` : "/sign-in"}>iniciá sesión</AuthLink>
      </AuthLinkRow>
    </AuthShell>
  );
}
