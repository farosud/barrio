"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { canBlockUser } from "@/lib/policy";
import { isValidReportReason } from "@/lib/safety/report-reasons";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

async function requireUserId(): Promise<{ supabase: SupabaseServerClient; userId: string }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");
  return { supabase, userId: data.user.id };
}

/** Only ever a relative, same-origin path - same rule as lib/safety/blocks.ts's safeRedirect. */
function safeRedirect(path: string, query: string): string {
  const base = path.startsWith("/") && !path.startsWith("//") ? path : "/profile";
  return `${base}${base.includes("?") ? "&" : "?"}${query}`;
}

/**
 * Report a person (ticket 016, mockup 17) from a surface other than the
 * event page's host line (ticket 010) - the attendee list and a member's
 * profile (app/c/[slug]/members/[userId]/page.tsx). Shares the same
 * `reports` table and `target_type = 'user'` shape as
 * lib/events/reports.ts's reportUserAction, but is not tied to a specific
 * event/host context, and adds the optional "también bloquear" checkbox
 * (ticket 016 scope) by calling block_user() right after, same function
 * lib/safety/blocks.ts's blockUserAction uses.
 */
export async function reportPersonAction(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUserId();

  const targetUserId = String(formData.get("target_user_id") ?? "");
  const communityId = String(formData.get("community_id") ?? "") || null;
  const reason = String(formData.get("reason") ?? "");
  const details = String(formData.get("details") ?? "").trim() || null;
  const alsoBlock = formData.get("also_block") === "on";
  const redirectTo = String(formData.get("redirect_to") ?? "/profile");

  if (!targetUserId || !isValidReportReason(reason)) {
    redirect(safeRedirect(redirectTo, "error=report_invalid"));
  }

  const { error } = await supabase.from("reports").insert({
    reporter_id: userId,
    target_type: "user",
    target_id: targetUserId,
    community_id: communityId,
    reason,
    details,
  });

  if (alsoBlock && canBlockUser({ actorId: userId, targetId: targetUserId })) {
    await supabase.rpc("block_user", { p_target: targetUserId });
  }

  redirect(safeRedirect(redirectTo, error ? "error=report_failed" : "reported_user=1"));
}

export type MyReport = {
  id: string;
  targetType: string;
  reason: string;
  details: string | null;
  status: string;
  createdAt: string;
};

/** "mis reportes" (ticket 016): the member's own reports, newest first - the existing "reports read own reports" policy (ticket 002) already covers this, no new function needed. */
export async function listMyReports(supabase: SupabaseServerClient, userId: string): Promise<MyReport[]> {
  const { data, error } = await supabase
    .from("reports")
    .select("id, target_type, reason, details, status, created_at")
    .eq("reporter_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id as string,
    targetType: row.target_type as string,
    reason: row.reason as string,
    details: row.details as string | null,
    status: row.status as string,
    createdAt: row.created_at as string,
  }));
}
