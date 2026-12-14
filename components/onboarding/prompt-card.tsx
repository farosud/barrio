"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";

/**
 * Mockup 03: the agent prompt as a mono card - a short preview, "copiar
 * prompt" as the main action and "ver completo" to read all of it.
 */
export function PromptCard({ prompt }: { prompt: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-4 rounded-card border border-line bg-bg-card p-4">
      {open ? (
        <pre className="max-h-72 overflow-y-auto font-mono text-[13px] leading-relaxed whitespace-pre-wrap text-text-primary">{prompt}</pre>
      ) : (
        <p className="line-clamp-4 font-mono text-[13px] leading-relaxed text-text-sub">{prompt}</p>
      )}
      <div className="flex gap-2">
        <CopyButton text={prompt} label="copiar prompt" copiedLabel="prompt copiado" variant="primary" size="md" />
        <Button type="button" variant="secondary" size="md" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          {open ? "ver menos" : "ver completo"}
        </Button>
      </div>
    </div>
  );
}
