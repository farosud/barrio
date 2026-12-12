import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Every onboarding step page and Server Action needs this: a signed-in,
 * email-verified member. Ticket 003's unverified members can still browse,
 * but the real onboarding questions (ticket 004) start only once verified -
 * see app/onboarding/page.tsx.
 */
export async function requireVerifiedMember(): Promise<{ supabase: SupabaseServerClient; userId: string }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    redirect("/welcome");
  }

  const { data: userRow } = await supabase
    .from("users")
    .select("email_verified_at")
    .eq("id", data.user.id)
    .single();

  if (!userRow?.email_verified_at) {
    redirect("/onboarding");
  }

  return { supabase, userId: data.user.id };
}
