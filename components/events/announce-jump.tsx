"use client";

import type { ReactNode } from "react";

type AnnounceJumpProps = {
  className?: string;
  children: ReactNode;
};

/**
 * "mandar un aviso" in the host block: scrolls to the avisos card and opens its
 * form, so the host lands on the text box instead of on a collapsed row they
 * have to tap again. Without JS it is still a plain "#avisos" link.
 */
export function AnnounceJump({ className, children }: AnnounceJumpProps) {
  return (
    <a
      href="#avisos"
      className={className}
      onClick={() => {
        const details = document.querySelector<HTMLDetailsElement>("#avisos details");
        if (!details) return;
        details.open = true;
        requestAnimationFrame(() => document.getElementById("announcement-body")?.focus());
      }}
    >
      {children}
    </a>
  );
}
