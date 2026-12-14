"use client";

// The only bit of onboarding that genuinely needs client-side script:
// copying the agent prompt to the clipboard. Everything else in ticket 004
// stays a plain Server Action form, matching tickets 001-003.
import { useState } from "react";
import { Button, type ButtonSize, type ButtonVariant } from "./button";

export function CopyButton({
  text,
  label,
  copiedLabel,
  variant = "secondary",
  size = "lg",
  className = "",
}: {
  text: string;
  label: string;
  copiedLabel: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // Clipboard may be unavailable (permissions, insecure context) - no-op.
        }
      }}
    >
      {copied ? copiedLabel : label}
    </Button>
  );
}
