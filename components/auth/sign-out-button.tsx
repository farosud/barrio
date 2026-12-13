"use client";

import { useState, type FormEvent } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { signOutAction } from "@/lib/auth/actions";
import { deletePushSubscriptionAction } from "@/lib/push/actions";
import { removeDevicePushOnSignOut } from "@/lib/push/sign-out";

/**
 * "cerrar sesión" (QA-02). Before the session ends, this browser's push
 * subscription is removed: its row on the server and the browser's own
 * subscription (Emi, 13 Dec 2026). Without JavaScript the form still posts
 * straight to signOutAction.
 */
export function SignOutButton() {
  const [leaving, setLeaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (leaving) return;
    setLeaving(true);
    await removeDevicePushOnSignOut({ deleteOnServer: deletePushSubscriptionAction });
    await signOutAction();
  }

  return (
    <form action={signOutAction} onSubmit={onSubmit}>
      <SubmitButton variant="secondary" className="w-full" pendingLabel="saliendo..." disabled={leaving}>
        {leaving ? "saliendo..." : "cerrar sesión"}
      </SubmitButton>
    </form>
  );
}
