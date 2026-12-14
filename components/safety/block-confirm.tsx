// Ticket 014: a confirmation step before blocking, shared by every
// "bloquear" entry point (the event page's host line and attendee list,
// a member's profile, and from there reachable from feedback's see-again
// list too) - a <details>/<summary> disclosure, same pattern the event
// page's own "cancelar plan" confirmation (ticket 013) already uses, not
// a client component or a browser confirm(). Forward-only, same as
// ticket 010's design: once blocked, every one of these surfaces stops
// showing that person at all (RLS/filters), so there is never an
// "already blocked, unblock here" state to render - /profile/blocks
// stays the only place to undo it.
import { blockUserAction } from "@/lib/safety/blocks";
import { SubmitButton } from "@/components/ui/submit-button";

type BlockConfirmProps = {
  userId: string;
  redirectTo: string;
  label?: string;
};

export function BlockConfirm({ userId, redirectTo, label = "a esta persona" }: BlockConfirmProps) {
  return (
    <details className="rounded-2xl border border-white/10 p-4">
      <summary className="cursor-pointer text-secondary text-warning">bloquear {label}</summary>
      <div className="mt-3 space-y-3">
        <p className="text-secondary text-text-secondary">
          no va a ver tus planes ni tus rsvps, y vos no vas a ver los suyos. podés deshacerlo después desde tu perfil.
        </p>
        <form action={blockUserAction}>
          <input type="hidden" name="user_id" value={userId} />
          <input type="hidden" name="redirect_to" value={redirectTo} />
          <SubmitButton variant="secondary" className="w-full">
            sí, bloquear
          </SubmitButton>
        </form>
      </div>
    </details>
  );
}
