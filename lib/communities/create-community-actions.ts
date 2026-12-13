"use server";

import { createClient } from "@/lib/supabase/server";
import { isPaletteKey, type PaletteKey } from "./palette";
import {
  hasCreateCommunityFormErrors,
  isCommunityAccessMode,
  validateCreateCommunityForm,
  type CreateCommunityFormErrors,
  type CreateCommunityFormInput,
} from "./create-community-validation";
import { checkSlugAvailable, createCommunity } from "./create-community";
import { isValidSlug } from "./slug";

/**
 * Backs the wizard's live slug check (step 1) - called from an onChange/
 * debounced handler in the client component, never from a useEffect
 * (eslint-plugin-react-hooks' set-state-in-effect rule is on for this
 * toolchain; see components/communities/create-community-wizard.tsx).
 * Returns false (not an error) for a signed-out caller or a badly shaped
 * slug, same as community_slug_available() itself.
 */
export async function checkSlugAvailabilityAction(slug: string): Promise<{ available: boolean }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { available: false };
  if (!isValidSlug(slug)) return { available: false };

  const available = await checkSlugAvailable(supabase, slug);
  return { available };
}

export type CreateCommunityActionResult =
  | { ok: true; slug: string; memberInviteCode: string; organizerInviteCodes: string[] }
  | { ok: false; errors: CreateCommunityFormErrors; message?: string };

/**
 * The wizard's final "crear comunidad" submit - validates once more
 * server-side (defense in depth; create_community() itself re-validates
 * everything a third time) and maps the one error the UI needs to tell
 * apart from a generic failure: a slug that was free when the member
 * started but got taken by someone else before they finished.
 */
export async function createCommunityAction(input: CreateCommunityFormInput): Promise<CreateCommunityActionResult> {
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  if (!authData.user) {
    return { ok: false, errors: {}, message: "iniciá sesión para crear una comunidad." };
  }

  const { data: userRow } = await supabase
    .from("users")
    .select("email_verified_at")
    .eq("id", authData.user.id)
    .single();
  if (!userRow?.email_verified_at) {
    return { ok: false, errors: {}, message: "confirmá tu email para crear una comunidad." };
  }

  const errors = validateCreateCommunityForm(input);
  if (hasCreateCommunityFormErrors(errors)) {
    return { ok: false, errors };
  }

  if (!isPaletteKey(input.accentKey) || !isCommunityAccessMode(input.accessMode)) {
    return { ok: false, errors: {}, message: "no pudimos crear la comunidad. probá de nuevo." };
  }

  const accentKey: PaletteKey = input.accentKey;

  try {
    const created = await createCommunity(supabase, {
      name: input.name.trim(),
      slug: input.slug,
      accentKey,
      coverKey: accentKey,
      accessMode: input.accessMode,
      rules: input.rules.trim() || null,
      organizerInvites: input.organizerInvites,
    });

    return {
      ok: true,
      slug: created.slug,
      memberInviteCode: created.memberInviteCode,
      organizerInviteCodes: created.organizerInviteCodes,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("slug_taken")) {
      return { ok: false, errors: { slug: "ese link ya está en uso, probá otro." } };
    }
    return { ok: false, errors: {}, message: "no pudimos crear la comunidad. probá de nuevo." };
  }
}
