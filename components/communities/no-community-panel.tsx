import Link from "next/link";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { openInviteInputAction } from "@/lib/invites/join-by-code-action";

export const INVITE_INPUT_ERROR = "no reconocemos ese link o código. pegá el link completo que te mandaron, o solo el código.";

/**
 * What a signed-in member who finished onboarding without a community sees on
 * "/": a way in with an invite link or code, a way to start their own
 * community, and a way to their profile. Pure content - the page supplies the frame.
 */
export function NoCommunityPanel({ error }: { error?: boolean }) {
  return (
    <>
      <p className="text-text-primary">sumate con el link de invitación que te mandaron, o armá tu propia comunidad.</p>
      <FormError message={error ? INVITE_INPUT_ERROR : null} />
      <form action={openInviteInputAction} className="space-y-3">
        <TextField
          label="link o código de invitación"
          name="invite_input"
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="pegalo acá"
          required
        />
        <SubmitButton variant="primary" className="w-full" pendingLabel="buscando...">
          sumarme
        </SubmitButton>
      </form>
      <Link href="/comunidades/nueva">
        <Button type="button" variant="secondary" className="w-full">
          crear una comunidad
        </Button>
      </Link>
      <Link href="/profile" className="block text-center text-secondary text-text-secondary underline">
        ir a mi perfil
      </Link>
      <SignOutButton />
    </>
  );
}
