import type { createClient } from "@/lib/supabase/server";
import { isFeedbackWindowOpen, type EventTiming } from "./window";
import type { FeedbackAggregate } from "./aggregate";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type SubmitFeedbackInput = {
  eventId: string;
  rating: number;
  hostRating: number;
  tags: string[];
  comment: string | null;
  seeAgainUserIds: string[];
};

/** Calls submit_feedback() (supabase/migrations/20261213050003_ticket009_submit_feedback.sql) - see that function for every rule enforced again server-side. */
export async function submitFeedback(supabase: SupabaseServerClient, input: SubmitFeedbackInput): Promise<void> {
  const { error } = await supabase.rpc("submit_feedback", {
    p_event_id: input.eventId,
    p_rating: input.rating,
    p_host_rating: input.hostRating,
    p_tags: input.tags,
    p_comment: input.comment,
    p_see_again_user_ids: input.seeAgainUserIds,
  });
  if (error) throw new Error(error.message);
}

export async function hasSubmittedFeedback(supabase: SupabaseServerClient, eventId: string, userId: string): Promise<boolean> {
  const { data, error } = await supabase.from("feedback").select("id").eq("event_id", eventId).eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data !== null;
}

type AttendeeRow = { user_id: string; first_name: string };

/** The other "going" attendees of an event, to pick "see again"s from - calls get_event_attendees() (RLS alone can't do this, see that migration's comment). */
export async function getEventAttendees(supabase: SupabaseServerClient, eventId: string): Promise<{ userId: string; firstName: string }[]> {
  const { data, error } = await supabase.rpc("get_event_attendees", { p_event_id: eventId });
  if (error) throw new Error(error.message);
  return ((data ?? []) as AttendeeRow[]).map((row) => ({ userId: row.user_id, firstName: row.first_name }));
}

/** Who the caller picked "see again" on who picked them back, for this event - private otherwise. */
export async function getMutualSeeAgain(supabase: SupabaseServerClient, eventId: string): Promise<{ userId: string; firstName: string }[]> {
  const { data, error } = await supabase.rpc("get_mutual_see_again", { p_event_id: eventId });
  if (error) throw new Error(error.message);
  return ((data ?? []) as AttendeeRow[]).map((row) => ({ userId: row.user_id, firstName: row.first_name }));
}

type AggregateRow = {
  ready: boolean;
  response_count: number | null;
  avg_rating: number | null;
  avg_host_rating: number | null;
  tag_counts: Record<string, number> | null;
};

/**
 * Calls get_feedback_aggregate() - only whoever manages the event may call
 * this (checked again server-side); lib/policy's canViewFeedbackAggregate
 * gates the page itself first. isAggregateReady() isn't re-applied here -
 * the database's own "ready" flag (same two numbers) is authoritative.
 */
export async function getFeedbackAggregate(supabase: SupabaseServerClient, eventId: string): Promise<FeedbackAggregate> {
  const { data, error } = await supabase.rpc("get_feedback_aggregate", { p_event_id: eventId }).single();
  if (error) throw new Error(error.message);
  const row = data as AggregateRow;
  return {
    ready: row.ready,
    responseCount: row.response_count,
    avgRating: row.avg_rating,
    avgHostRating: row.avg_host_rating,
    tagCounts: row.tag_counts ?? {},
  };
}

export type PastEventForFeedback = {
  id: string;
  title: string;
  startAt: string;
  endAt: string | null;
  feedbackSubmitted: boolean;
  feedbackWindowOpen: boolean;
};

type PastEventRow = {
  id: string;
  title: string;
  start_at: string;
  end_at: string | null;
};

/**
 * "Mis planes > pasados" (ticket 009 scope): every plan the member went
 * to that has already started, newest first, with whether they already
 * left feedback and whether the window is still open - the page uses
 * this to show "dejá tu feedback", "ya lo hiciste" or nothing once the
 * window has closed.
 */
export async function listPastGoingEvents(supabase: SupabaseServerClient, communityId: string, userId: string): Promise<PastEventForFeedback[]> {
  const { data: rsvpRows, error: rsvpError } = await supabase.from("rsvps").select("event_id").eq("user_id", userId).eq("status", "going");
  if (rsvpError) throw new Error(rsvpError.message);
  const eventIds = (rsvpRows ?? []).map((row) => row.event_id as string);
  if (eventIds.length === 0) return [];

  const { data: eventRows, error: eventsError } = await supabase
    .from("events")
    .select("id, title, start_at, end_at")
    .eq("community_id", communityId)
    .in("id", eventIds)
    .lt("start_at", new Date().toISOString())
    .order("start_at", { ascending: false });
  if (eventsError) throw new Error(eventsError.message);
  if (!eventRows || eventRows.length === 0) return [];

  const { data: feedbackRows, error: feedbackError } = await supabase
    .from("feedback")
    .select("event_id")
    .eq("user_id", userId)
    .in(
      "event_id",
      eventRows.map((row) => row.id as string),
    );
  if (feedbackError) throw new Error(feedbackError.message);
  const submittedEventIds = new Set((feedbackRows ?? []).map((row) => row.event_id as string));

  return (eventRows as PastEventRow[]).map((row) => {
    const timing: EventTiming = { startAt: row.start_at, endAt: row.end_at };
    return {
      id: row.id,
      title: row.title,
      startAt: row.start_at,
      endAt: row.end_at,
      feedbackSubmitted: submittedEventIds.has(row.id),
      feedbackWindowOpen: isFeedbackWindowOpen(timing),
    };
  });
}
