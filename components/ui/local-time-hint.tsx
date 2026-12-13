"use client";

import { useEffect, useState } from "react";
import { localTimeHint } from "@/lib/time/local-hint";

/** A second, muted time line for members whose device is in another time zone than the community. Renders nothing on the server and nothing when the zones agree. */
export function LocalTimeHint({ startAt, communityTimeZone }: { startAt: string; communityTimeZone: string }) {
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    setHint(localTimeHint(startAt, communityTimeZone, Intl.DateTimeFormat().resolvedOptions().timeZone));
  }, [startAt, communityTimeZone]);

  return hint ? <span className="block text-xs text-text-muted">{hint}</span> : null;
}
