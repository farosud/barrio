// Picks the VenueSource and PlanCopyGenerator from env (VENUE_SOURCE, PLAN_COPY).
// VENUE_SOURCE: "db" (default when a Supabase client is given) reads
// public.venues; "seed" uses the bundled demo list. Anything else falls back,
// so a typo never breaks the deck.
import type { createClient } from "@/lib/supabase/server";
import { DbVenueSource } from "./db-source";
import { SeedVenueSource } from "./seed-source";
import { TemplateCopy } from "./template-copy";
import type { PlanCopyGenerator, VenueSource } from "./types";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export function selectVenueSource(
  supabase?: SupabaseServerClient,
  env: Record<string, string | undefined> = process.env,
): VenueSource {
  const wanted = env.VENUE_SOURCE || (supabase ? "db" : "seed");
  if (wanted === "db" && supabase) return new DbVenueSource(supabase);
  return new SeedVenueSource();
}

export function selectPlanCopy(env: Record<string, string | undefined> = process.env): PlanCopyGenerator {
  switch (env.PLAN_COPY ?? "template") {
    default:
      return new TemplateCopy();
  }
}
