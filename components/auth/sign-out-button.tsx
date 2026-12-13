import { SubmitButton } from "@/components/ui/submit-button";
import { signOutAction } from "@/lib/auth/actions";

export function SignOutButton() {
  return (
    <form action={signOutAction}>
      <SubmitButton variant="secondary" className="w-full" pendingLabel="saliendo...">
        cerrar sesión
      </SubmitButton>
    </form>
  );
}
