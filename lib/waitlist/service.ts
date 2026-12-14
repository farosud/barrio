// Ticket P0G-14. Thin wrappers over the SQL functions in
// supabase/migrations/20261214160001_p0g14_waitlist_claims.sql - all the
// real logic (capacity, fairness, idempotency) lives there; see that file's
// comments and lib/waitlist/rules.ts's pure mirror of the decision rules.
import type { createClient } from "@/lib/supabase/server";
import type { GoingConfirmationPrompt, WaitlistOffer } from "./types";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

type WaitlistOfferRow = {
  id: string;
  event_id: string;
  rsvp_id: string;
  user_id: string;
  status: WaitlistOffer["status"];
  offered_at: string;
  expires_at: string;
  resolved_at: string | null;
};

function toWaitlistOffer(row: WaitlistOfferRow): WaitlistOffer {
  return {
    id: row.id,
    eventId: row.event_id,
    rsvpId: row.rsvp_id,
    userId: row.user_id,
    status: row.status,
    offeredAt: row.offered_at,
    expiresAt: row.expires_at,
    resolvedAt: row.resolved_at,
  };
}

/**
 * The caller's own pending, unexpired offer for this event, or null. RLS
 * already limits reads to the caller's own rows - the explicit filters just
 * keep the query narrow and the "pending and not past its deadline" rule
 * explicit (sync_event_waitlist()/run_waitlist_cron() resolve a stale one
 * before this is ever read on a page, but a defensive filter costs nothing).
 */
export async function getMyWaitlistOffer(supabase: SupabaseServerClient, eventId: string, userId: string): Promise<WaitlistOffer | null> {
  const { data, error } = await supabase
    .from("waitlist_offers")
    .select("id, event_id, rsvp_id, user_id, status, offered_at, expires_at, resolved_at")
    .eq("event_id", eventId)
    .eq("user_id", userId)
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toWaitlistOffer(data as WaitlistOfferRow) : null;
}

type GoingConfirmationPromptRow = {
  id: string;
  event_id: string;
  rsvp_id: string;
  user_id: string;
  status: GoingConfirmationPrompt["status"];
  sent_at: string;
  expires_at: string;
  resolved_at: string | null;
};

function toGoingConfirmationPrompt(row: GoingConfirmationPromptRow): GoingConfirmationPrompt {
  return {
    id: row.id,
    eventId: row.event_id,
    rsvpId: row.rsvp_id,
    userId: row.user_id,
    status: row.status,
    sentAt: row.sent_at,
    expiresAt: row.expires_at,
    resolvedAt: row.resolved_at,
  };
}

/** The caller's own pending "¿seguís yendo?" prompt for this event, or null. */
export async function getMyGoingConfirmationPrompt(
  supabase: SupabaseServerClient,
  eventId: string,
  userId: string,
): Promise<GoingConfirmationPrompt | null> {
  const { data, error } = await supabase
    .from("going_confirmation_prompts")
    .select("id, event_id, rsvp_id, user_id, status, sent_at, expires_at, resolved_at")
    .eq("event_id", eventId)
    .eq("user_id", userId)
    .eq("status", "pending")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toGoingConfirmationPrompt(data as GoingConfirmationPromptRow) : null;
}

/**
 * "lo quiero". Throws with a short message on failure (offer not theirs,
 * already resolved, expired, or the rare race where the seat is gone) -
 * callers show that message rather than a generic one.
 */
export async function claimWaitlistOffer(supabase: SupabaseServerClient, offerId: string): Promise<void> {
  const { error } = await supabase.rpc("claim_waitlist_offer", { p_offer_id: offerId });
  if (error) throw new Error(error.message);
}

export type GoingConfirmationAnswer = "yes" | "no";

/** "sí, sigo yendo" / "no, bajo mi lugar". */
export async function answerGoingConfirmation(supabase: SupabaseServerClient, promptId: string, answer: GoingConfirmationAnswer): Promise<void> {
  const { error } = await supabase.rpc("answer_going_confirmation", { p_prompt_id: promptId, p_answer: answer });
  if (error) throw new Error(error.message);
}

/**
 * The on-demand freshness check (app/c/[slug]/events/[eventId]/page.tsx):
 * resolves this one plan's waitlist state (expire anything overdue, top up
 * any free seat) before the page reads it. Best-effort - the hourly cron
 * (run_waitlist_cron) stays the source of truth, so a failure here (e.g. a
 * transient connection issue) must never break the page. Swallows its own
 * errors; callers do not need a try/catch.
 */
export async function syncEventWaitlist(supabase: SupabaseServerClient, eventId: string): Promise<void> {
  try {
    const { error } = await supabase.rpc("sync_event_waitlist", { p_event_id: eventId });
    if (error) throw new Error(error.message);
  } catch {
    // Freshness nicety only - see the function comment above.
  }
}
