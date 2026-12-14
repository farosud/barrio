"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { canApprove } from "@/lib/policy";
import { decideApproval, type ApprovalDecision } from "./service";

async function requireOrganizerOrAdmin(communityId: string): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  const { data: membershipRow } = await supabase
    .from("memberships")
    .select("role")
    .eq("community_id", communityId)
    .eq("user_id", data.user.id)
    .maybeSingle();

  if (!membershipRow || !canApprove(membershipRow.role)) {
    redirect("/welcome");
  }
}

async function decide(formData: FormData, decision: ApprovalDecision): Promise<void> {
  const slug = String(formData.get("slug") ?? "");
  const communityId = String(formData.get("community_id") ?? "");
  const eventId = String(formData.get("event_id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim() || null;

  await requireOrganizerOrAdmin(communityId);

  // decide_approval() refuses a decline or a change request without a note
  // (the proposer needs to know why); say that, not a generic failure.
  if (decision !== "approve" && !reason) {
    redirect("/c/" + slug + "/queue?error=note_required&event=" + encodeURIComponent(eventId));
  }

  const supabase = await createClient();
  try {
    await decideApproval(supabase, eventId, decision, reason);
  } catch {
    redirect(`/c/${slug}/queue?error=decision_failed`);
  }

  redirect(`/c/${slug}/queue?decided=1`);
}

export async function approveProposalAction(formData: FormData): Promise<void> {
  await decide(formData, "approve");
}

export async function declineProposalAction(formData: FormData): Promise<void> {
  await decide(formData, "decline");
}

export async function requestChangesAction(formData: FormData): Promise<void> {
  await decide(formData, "request_changes");
}
