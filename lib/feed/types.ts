import type { EventType, LocationType } from "@/lib/policy";

export type FeedEvent = {
  id: string;
  type: EventType;
  title: string;
  startAt: string;
  maxPeople: number;
  locationType: LocationType;
  zone: string | null;
  hostId: string;
  hostDisplayName: string | null;
  goingCount: number;
  tags: string[];
};

export type MemberSignals = {
  interests: string[];
  zones: string[];
  availability: Record<string, boolean>;
  /** From the agent-paste preference preview (lib/onboarding/agent-paste.ts) - null when the member never pasted one. */
  modality: "online" | "presencial" | "híbrido" | null;
  /** Event types the member has previously RSVP'd "going" to - used for the novelty signal. */
  pastGoingTypes: ReadonlySet<EventType>;
};

export type ScoredFeedEvent = FeedEvent & {
  score: number;
  reason: string;
};
