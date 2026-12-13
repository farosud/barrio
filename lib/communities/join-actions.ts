"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  cleanJoinText,
  JOIN_QUESTION_MAX,
  type JoinDecision,
  type RequestOutcome,
} from "./join-validation";
import { decideJoinRequest, joinPublicCommunity, requestToJoin, setJoinQuestion } from "./join";

function text(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

/** The landing's "mandar solicitud" form. Every outcome comes back to the landing as a query param. */
export async function requestToJoinAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  let outcome: RequestOutcome;
  try {
    outcome = await requestToJoin(supabase, slug, cleanJoinText(formData.get("answer")), cleanJoinText(formData.get("note")));
  } catch {
    redirect(`/c/${slug}/unirme?error=request_failed`);
  }

  redirect(`/c/${slug}/unirme?outcome=${outcome}`);
}

/** The landing's "sumarme" button for a public community. */
export async function joinPublicAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  let outcome: string;
  try {
    outcome = await joinPublicCommunity(supabase, slug);
  } catch {
    redirect(`/c/${slug}/unirme?error=join_failed`);
  }

  if (outcome === "joined") redirect(`/c/${slug}`);
  redirect(`/c/${slug}/unirme?joined=${outcome}`);
}

async function decide(formData: FormData, decision: JoinDecision): Promise<void> {
  const slug = text(formData, "slug");
  const requestId = text(formData, "request_id");

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  try {
    await decideJoinRequest(supabase, requestId, decision);
  } catch {
    redirect(`/c/${slug}/solicitudes?error=decision_failed`);
  }

  redirect(`/c/${slug}/solicitudes?decided=${decision}`);
}

/** Approve from the minimal queue. One action per button (like the approval queue), no reliance on the submitter's value. */
export async function approveJoinRequestAction(formData: FormData): Promise<void> {
  await decide(formData, "approved");
}

/** Decline from the minimal queue. */
export async function declineJoinRequestAction(formData: FormData): Promise<void> {
  await decide(formData, "declined");
}

/** Admin-only: the question shown on the request form. */
export async function setJoinQuestionAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const communityId = text(formData, "community_id");
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  const { data: membershipRow } = await supabase
    .from("memberships")
    .select("role")
    .eq("community_id", communityId)
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (!membershipRow || membershipRow.role !== "admin") redirect(`/c/${slug}/solicitudes?error=question_failed`);

  try {
    await setJoinQuestion(supabase, communityId, cleanJoinText(formData.get("question"), JOIN_QUESTION_MAX));
  } catch {
    redirect(`/c/${slug}/solicitudes?error=question_failed`);
  }

  redirect(`/c/${slug}/solicitudes?question=saved`);
}
