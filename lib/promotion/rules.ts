// Ticket 026: spec 3.5, "moving up and down". Pure mirror of
// supabase/migrations/20261213210002_ticket026_promotion.sql
// (trusted_host_eligible), unit tested with fixed numbers so the two cannot
// drift apart. Keep the constants in sync with that function.
export const TRUSTED_HOST_RULES = {
  minHostedPlans: 2,
  minResponses: 6,
  minAverageHostRating: 4.0,
  minDaysInCommunity: 30,
} as const;

export type TrustedHostStats = {
  /** Published, not cancelled, already ended. */
  hostedPlans: number;
  /** Feedback responses (host_rating) across those plans. */
  responses: number;
  /** Average host_rating across those responses; null with none. */
  averageHostRating: number | null;
  /** Whole days since joining the community. */
  daysInCommunity: number;
  /** Reports about them resolved as upheld. */
  upheldReports: number;
  /** Already demoted from trusted host here (by an organizer or an upheld safety report). */
  wasDemoted: boolean;
};

export type MissingRule = "plans" | "responses" | "rating" | "days" | "upheld_report" | "demoted_before";

/** Which rules the member does not meet yet; empty means eligible. */
export function missingTrustedHostRules(stats: TrustedHostStats): MissingRule[] {
  const missing: MissingRule[] = [];
  if (stats.hostedPlans < TRUSTED_HOST_RULES.minHostedPlans) missing.push("plans");
  if (stats.responses < TRUSTED_HOST_RULES.minResponses) missing.push("responses");
  if ((stats.averageHostRating ?? 0) < TRUSTED_HOST_RULES.minAverageHostRating) missing.push("rating");
  if (stats.daysInCommunity < TRUSTED_HOST_RULES.minDaysInCommunity) missing.push("days");
  if (stats.upheldReports > 0) missing.push("upheld_report");
  if (stats.wasDemoted) missing.push("demoted_before");
  return missing;
}

export function isTrustedHostEligible(stats: TrustedHostStats): boolean {
  return missingTrustedHostRules(stats).length === 0;
}

/** Whole days between two instants, as the SQL does (floor of the elapsed time). */
export function wholeDaysBetween(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / 86_400_000);
}

/** Safety categories: an upheld one about a trusted host demotes them (spec 3.5). */
export const SAFETY_REPORT_REASONS = ["unsafe", "harassment"] as const;

export function isSafetyReportReason(reason: string): boolean {
  return (SAFETY_REPORT_REASONS as readonly string[]).includes(reason);
}
