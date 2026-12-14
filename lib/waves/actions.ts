"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  attachInviteToWave,
  closeWave,
  createWave,
  createWaveInvite,
  openWave,
  rescheduleWave,
  waitForWave,
} from "./service";
import { parseCreateWaveForm, parseOpensAt, WAVE_DATABASE_MESSAGES, WAVE_FORM_ERROR_MESSAGES } from "./validation";

function text(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");
  return supabase;
}

function back(slug: string, query: string): never {
  redirect(`/c/${slug}/tandas?${query}`);
}

/** The database's own es-AR message travels in the URL for the few limit errors an admin should read. */
function failure(slug: string, error: unknown): never {
  const message = error instanceof Error ? error.message : "";
  const known = WAVE_DATABASE_MESSAGES.find((candidate) => message.includes(candidate));
  return back(slug, known ? `msg=${encodeURIComponent(known)}` : "error=wave_failed");
}

export async function createWaveAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const communityId = text(formData, "community_id");
  const supabase = await requireUser();

  const parsed = parseCreateWaveForm(formData);
  if (!parsed.ok) return back(slug, `msg=${encodeURIComponent(WAVE_FORM_ERROR_MESSAGES[parsed.error])}`);

  try {
    await createWave(supabase, { communityId, ...parsed.input });
  } catch (error) {
    return failure(slug, error);
  }
  return back(slug, "done=created");
}

export async function rescheduleWaveAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const supabase = await requireUser();

  const opensAt = parseOpensAt(formData.get("opens_at"));
  if (!opensAt.ok) return back(slug, `msg=${encodeURIComponent(WAVE_FORM_ERROR_MESSAGES.date)}`);

  try {
    await rescheduleWave(supabase, text(formData, "wave_id"), opensAt.value);
  } catch (error) {
    return failure(slug, error);
  }
  return back(slug, "done=rescheduled");
}

export async function openWaveAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const supabase = await requireUser();
  try {
    await openWave(supabase, text(formData, "wave_id"));
  } catch (error) {
    return failure(slug, error);
  }
  return back(slug, "done=opened");
}

export async function closeWaveAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const supabase = await requireUser();
  try {
    await closeWave(supabase, text(formData, "wave_id"));
  } catch (error) {
    return failure(slug, error);
  }
  return back(slug, "done=closed");
}

export async function createWaveInviteAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const supabase = await requireUser();
  try {
    await createWaveInvite(supabase, text(formData, "wave_id"));
  } catch (error) {
    return failure(slug, error);
  }
  return back(slug, "done=link");
}

export async function attachInviteAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const inviteId = text(formData, "invite_id");
  const supabase = await requireUser();
  if (!inviteId) return back(slug, "error=wave_failed");
  try {
    await attachInviteToWave(supabase, inviteId, text(formData, "wave_id"));
  } catch (error) {
    return failure(slug, error);
  }
  return back(slug, "done=attached");
}

/** The invite page's "avisarme cuando abra". */
export async function waitForWaveAction(formData: FormData): Promise<void> {
  const code = text(formData, "code");
  const supabase = await requireUser();

  let outcome: string;
  try {
    outcome = await waitForWave(supabase, code);
  } catch {
    redirect(`/invite/${encodeURIComponent(code)}?error=wait_failed`);
  }
  redirect(`/invite/${encodeURIComponent(code)}?wait=${outcome}`);
}

/** The invite page's "sumarme" for a signed-in person: the same redeem_invite() the sign-up path calls. */
export async function joinWithInviteAction(formData: FormData): Promise<void> {
  const code = text(formData, "code");
  const supabase = await requireUser();

  const { data: authData } = await supabase.auth.getUser();
  const { data: userRow } = await supabase
    .from("users")
    .select("email_verified_at")
    .eq("id", authData.user?.id ?? "")
    .maybeSingle();
  if (!userRow?.email_verified_at) redirect(`/invite/${encodeURIComponent(code)}?error=unverified`);

  const { data, error } = await supabase.rpc("redeem_invite", { invite_code: code }).single();
  const result = data as { joined: boolean; reason: string | null; community_slug: string | null } | null;
  if (error || !result) redirect(`/invite/${encodeURIComponent(code)}?error=join_failed`);
  if (result.joined && result.community_slug) redirect(`/c/${result.community_slug}`);
  // P0 gap (spec 3.5): the link itself is fine, but its creator is at their
  // monthly cap - a clearer message than the generic join_failed one below.
  if (result.reason === "inviter_capped") redirect(`/invite/${encodeURIComponent(code)}?error=invite_capped`);
  redirect(`/invite/${encodeURIComponent(code)}`);
}
