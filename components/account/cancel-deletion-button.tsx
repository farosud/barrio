// "cancelar eliminación" - the explicit button on the "tu cuenta se va a
// borrar" screen (app/page.tsx). Plain form/Server Action, same pattern as
// SignOutButton, since there is nothing here that needs a confirm step of
// its own (undoing a deletion request is always safe).
import { SubmitButton } from "@/components/ui/submit-button";
import { cancelAccountDeletionAction } from "@/lib/account/actions";

export function CancelAccountDeletionButton() {
  return (
    <form action={cancelAccountDeletionAction}>
      <SubmitButton variant="primary" className="w-full" pendingLabel="cancelando...">
        cancelar eliminación
      </SubmitButton>
    </form>
  );
}
