// Picks the VenueSource and PlanCopyGenerator from env (VENUE_SOURCE, PLAN_COPY).
// Only the seed source and template copy exist today; anything else falls
// back to them so a typo never breaks the deck.
import { SeedVenueSource } from "./seed-source";
import { TemplateCopy } from "./template-copy";
import type { PlanCopyGenerator, VenueSource } from "./types";

export function selectVenueSource(env: Record<string, string | undefined> = process.env): VenueSource {
  switch (env.VENUE_SOURCE ?? "seed") {
    default:
      return new SeedVenueSource();
  }
}

export function selectPlanCopy(env: Record<string, string | undefined> = process.env): PlanCopyGenerator {
  switch (env.PLAN_COPY ?? "template") {
    default:
      return new TemplateCopy();
  }
}
