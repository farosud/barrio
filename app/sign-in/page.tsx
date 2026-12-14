import { AuthError, AuthLink, AuthLinkRow, AuthNotice, AuthShell } from "@/components/auth/auth-shell";
import { TextField } from "@/components/ui/text-field";
import { ValidatedForm } from "@/components/ui/form-validation";
import { signInAction } from "@/lib/auth/actions";
import { authErrorMessage } from "@/lib/auth/messages";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads searchParams per request (error/reset messages, invite carry-through) - never prerendered.
export const instant = false;

type SignInPageProps = {
  searchParams: Promise<{ error?: string; reset?: string; invite?: string; email?: string }>;
};

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const params = await searchParams;

  return (
    <AuthShell title="iniciá sesión" subtitle="con tu email y contraseña." backHref="/welcome">
      <AuthError message={authErrorMessage(params.error)} />
      <AuthNotice message={params.reset ? "contraseña actualizada. iniciá sesión de nuevo." : null} />
      <ValidatedForm action={signInAction} className="space-y-4">
        <TextField label="email" name="email" type="email" autoComplete="email" defaultValue={params.email ?? ""} required />
        <TextField label="contraseña" name="password" type="password" autoComplete="current-password" required />
        <SubmitButton variant="primary" className="w-full" pendingLabel="entrando...">
          iniciar sesión
        </SubmitButton>
      </ValidatedForm>
      <div className="space-y-1">
        <AuthLinkRow>
          <AuthLink href="/forgot-password">olvidé mi contraseña</AuthLink>
        </AuthLinkRow>
        <AuthLinkRow>
          <span>¿no tenés cuenta?</span>
          <AuthLink href={params.invite ? `/sign-up?invite=${encodeURIComponent(params.invite)}` : "/sign-up"}>creá una</AuthLink>
        </AuthLinkRow>
      </div>
    </AuthShell>
  );
}
