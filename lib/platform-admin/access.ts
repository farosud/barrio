import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type PlatformStaffContext = {
  supabase: SupabaseServerClient;
  userId: string;
};

/**
 * Every /admin page and Server Action starts here. A logged-out visitor
 * and any logged-in, non-staff caller (a regular member, a community
 * admin, anyone) get a genuine 404 - not a redirect to sign-in, not a
 * "not for you" card. This works by reading public.platform_staff for the
 * caller's own row under RLS: its SELECT policy is `is_platform_staff
 * (auth.uid())`, so a non-staff caller's own row - if it even existed -
 * would still be invisible to them. There is no separate "am I staff"
 * trust boundary to get wrong.
 */
export async function requirePlatformStaff(): Promise<PlatformStaffContext> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    notFound();
  }

  const { data: staffRow } = await supabase
    .from("platform_staff")
    .select("user_id")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (!staffRow) {
    notFound();
  }

  return { supabase, userId: data.user.id };
}
