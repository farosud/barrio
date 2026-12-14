import Link from "next/link";
import { formatUnreadBadge, unreadLabel } from "@/lib/notifications/inbox";

/**
 * The bell that opens /avisos (ticket 021, feed header). Presentational:
 * the caller passes the count (lib/notifications/inbox-service.ts's
 * getUnreadCount). The accessible name carries the count in words; the
 * visual badge is aria-hidden and capped at "9+".
 */
export function InboxBell({ unreadCount = 0, className = "" }: { unreadCount?: number; className?: string }) {
  const badge = formatUnreadBadge(unreadCount);
  return (
    <Link
      href="/avisos"
      data-testid="inbox-bell"
      aria-label={badge ? `avisos, ${unreadLabel(unreadCount)}` : "avisos"}
      className={`relative inline-flex h-10 w-10 items-center justify-center rounded-full bg-bg-card text-text-primary focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none ${className}`}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {badge ? (
        <span
          aria-hidden="true"
          data-testid="bell-badge"
          className="absolute -top-1 -right-1 min-w-[18px] rounded-full bg-accent-warm px-1 text-center text-[10px] leading-[18px] font-semibold text-bg-base"
        >
          {badge}
        </span>
      ) : null}
    </Link>
  );
}
