"use client";

// The "X de N" number on a plan is rendered by the server, so after an RSVP it stayed stale until
// the whole page had been re-rendered (seconds). RsvpButtons tells this store the count it expects
// right away; the number follows it, and goes back to the server's value as soon as a fresh render
// brings a different one. No provider needed: the chip and the buttons live in different parts of the page.
import { useSyncExternalStore } from "react";

type Entry = { basedOn: number; count: number };

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Show `count` for this plan until the server renders a count other than `basedOn`. */
export function setLiveGoingCount(eventId: string, basedOn: number, count: number): void {
  entries.set(eventId, { basedOn, count });
  for (const listener of listeners) listener();
}

/** The count to show: the expected one while it is still based on what the server last rendered. */
export function useLiveGoingCount(eventId: string, serverCount: number): number {
  const entry = useSyncExternalStore(
    subscribe,
    () => entries.get(eventId),
    () => undefined,
  );
  return entry && entry.basedOn === serverCount ? entry.count : serverCount;
}

export function LiveGoingCount({ eventId, serverCount }: { eventId: string; serverCount: number }) {
  return <>{useLiveGoingCount(eventId, serverCount)}</>;
}
