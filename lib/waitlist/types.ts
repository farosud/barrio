// Ticket P0G-14: timed waitlist offers and the 24h "¿seguís yendo?" ask.
// See supabase/migrations/20261214160001_p0g14_waitlist_claims.sql for the
// authoritative state machine; this file just types what TypeScript reads
// and writes.

/** waitlist_offers.status - see the migration's top comment for the full state machine. */
export type WaitlistOfferStatus = "pending" | "claimed" | "expired" | "cancelled";

export type WaitlistOffer = {
  id: string;
  eventId: string;
  rsvpId: string;
  userId: string;
  status: WaitlistOfferStatus;
  offeredAt: string;
  expiresAt: string;
  resolvedAt: string | null;
};

/** going_confirmation_prompts.status. */
export type GoingConfirmationStatus = "pending" | "confirmed" | "declined" | "expired_to_maybe" | "expired_kept";

export type GoingConfirmationPrompt = {
  id: string;
  eventId: string;
  rsvpId: string;
  userId: string;
  status: GoingConfirmationStatus;
  sentAt: string;
  expiresAt: string;
  resolvedAt: string | null;
};

/** run_waitlist_cron()'s one-row result. */
export type WaitlistCronResult = {
  offersCreated: number;
  offersExpired: number;
  promptsCreated: number;
  promptsExpiredToMaybe: number;
  promptsExpiredKept: number;
};
