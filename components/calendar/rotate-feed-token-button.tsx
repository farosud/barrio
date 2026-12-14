"use client";

// Ticket 010: the plaintext calendar feed token only exists for this one
// response (rotateCalendarFeedTokenAction) - it has to land in React state
// to be shown and copied, never in a redirect URL (which would leak it
// into browser history and server logs). Called directly as a plain async
// function, not through a <form action>, same reasoning as
// components/invites/copy-button.tsx's clipboard use.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { rotateCalendarFeedTokenAction } from "@/lib/calendar/actions";

export function RotateFeedTokenButton({ hasExistingToken }: { hasExistingToken: boolean }) {
  const [feedUrl, setFeedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, setPending] = useState(false);

  if (feedUrl) {
    return (
      <div className="space-y-2">
        <p className="rounded-xl bg-warning-surface px-3 py-2 text-secondary text-warning">
          copiá este link ahora - no lo vamos a mostrar de nuevo.
        </p>
        <p className="break-all rounded-xl bg-bg-sheet px-3 py-2 font-mono text-caption text-text-primary">{feedUrl}</p>
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={async () => {
            await navigator.clipboard.writeText(feedUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "copiado" : "copiar link"}
        </Button>
      </div>
    );
  }

  return (
    <Button
      type="button"
      variant={hasExistingToken ? "secondary" : "primary"}
      className="w-full"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        try {
          const result = await rotateCalendarFeedTokenAction(window.location.origin);
          setFeedUrl(result.feedUrl);
        } finally {
          setPending(false);
        }
      }}
    >
      {hasExistingToken ? "rotar link (invalida el anterior)" : "generar mi link"}
    </Button>
  );
}
