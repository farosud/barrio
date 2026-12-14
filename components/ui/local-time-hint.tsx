"use client";

import { useSyncExternalStore } from "react";
import { localTimeHint } from "@/lib/time/local-hint";

const noopSubscribe = () => () => {};
const viewerZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** A second, muted time line for members whose device is in another time zone than the community. Renders nothing on the server and nothing when the zones agree. */
export function LocalTimeHint({ startAt, communityTimeZone }: { startAt: string; communityTimeZone: string }) {
  const zone = useSyncExternalStore(noopSubscribe, viewerZone, () => null);
  const hint = zone ? localTimeHint(startAt, communityTimeZone, zone) : null;
  return hint ? <span className="block text-caption text-text-tertiary">{hint}</span> : null;
}
