"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * The round back arrow on every screen below a tab (spec: one tap back).
 * Goes back in history when the member came from inside barrio, otherwise
 * to `href` - so a shared link still has somewhere sensible to go.
 */
export function BackButton({ href, label = "volver" }: { href: string; label?: string }) {
  const router = useRouter();
  return (
    <Link
      href={href}
      aria-label={label}
      onClick={(event) => {
        if (typeof window === "undefined") return;
        const sameOrigin = document.referrer.startsWith(window.location.origin);
        if (sameOrigin && window.history.length > 1) {
          event.preventDefault();
          router.back();
        }
      }}
      className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-bg-card text-text-primary transition active:scale-95 focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none motion-reduce:transition-none"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 12H5M11 18l-6-6 6-6" />
      </svg>
    </Link>
  );
}
