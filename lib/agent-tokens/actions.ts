"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isValidExpiryDays, type TokenExpiryDays } from "./token";
import { createAgentToken, revokeAgentToken } from "./service";
import type { CreatedAgentToken } from "./types";

export type CreateAgentTokenState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "created"; token: CreatedAgentToken };

/**
 * A plain Server Action (not a form `action` with a redirect, unlike the
 * rest of the app) because the plaintext token only exists for this one
 * response - it is never stored, so it can't be shown again on a reload.
 * `useActionState` (components/agent-tokens/create-token-form.tsx) keeps it
 * in client state only, never in a URL or server log.
 */
export async function createAgentTokenAction(
  _prevState: CreateAgentTokenState,
  formData: FormData,
): Promise<CreateAgentTokenState> {
  const name = String(formData.get("name") ?? "").trim();
  const expiresInDays = Number(formData.get("expires_in_days"));

  if (name.length === 0) {
    return { status: "error", message: "ponele un nombre al token." };
  }
  if (!isValidExpiryDays(expiresInDays)) {
    return { status: "error", message: "elegí una expiración válida." };
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    return { status: "error", message: "iniciá sesión de nuevo." };
  }

  try {
    const token = await createAgentToken(supabase, data.user.id, name, expiresInDays as TokenExpiryDays);
    // The page lists tokens server-side; without this it keeps saying "todavía no creaste ningún token" next to the new one.
    revalidatePath("/profile/agent-access");
    return { status: "created", token };
  } catch {
    return { status: "error", message: "no pudimos crear el token. probá de nuevo." };
  }
}

export async function revokeAgentTokenAction(formData: FormData): Promise<void> {
  const tokenId = String(formData.get("token_id") ?? "");
  const supabase = await createClient();

  try {
    await revokeAgentToken(supabase, tokenId);
  } catch {
    redirect("/profile/agent-access?error=revoke_failed");
  }

  redirect("/profile/agent-access");
}
