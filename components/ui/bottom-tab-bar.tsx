import Link from "next/link";
import type { ReactNode } from "react";
import { formatUnreadBadge, unreadLabel } from "@/lib/notifications/inbox";

/** Everything the tab bar can mark active. Pages that aren't one of these
 * five (event detail, queue, invites, feedback) pass no `active` at all -
 * highlighting the closest guess would just as often be wrong (see
 * docs/STATUS.md, ticket 015). */
export type BottomTabKey = "semana" | "planes" | "proponer" | "avisos" | "perfil";

export type BottomTabBarProps = {
  active?: BottomTabKey;
  /** The community to link into - null/omitted (e.g. /profile, or a member
   * with no community yet) falls every link here back to "/", which
   * app/page.tsx already sends to the right place. */
  communitySlug?: string | null;
  /** Unread notices in the member's inbox (ticket 021), shown as a badge
   * on "avisos". Pages don't pass this themselves: they render
   * components/notifications/member-tab-bar.tsx, which reads it once. */
  unreadCount?: number;
  /** Plans waiting for this member's approval (organizers and admins), shown as a dot on "vos". */
  pendingApprovals?: number;
  className?: string;
};

type LinkTab = { key: BottomTabKey; label: string; href: string; icon: ReactNode };

const ICON_PROPS = {
  "aria-hidden": true,
  viewBox: "0 0 24 24",
  className: "h-6 w-6",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

const ICONS = {
  semana: (
    <svg {...ICON_PROPS}>
      <rect x="3.5" y="5" width="17" height="15" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  ),
  planes: (
    <svg {...ICON_PROPS}>
      <path d="M6 4h12a1 1 0 0 1 1 1v15l-7-4-7 4V5a1 1 0 0 1 1-1Z" />
    </svg>
  ),
  proponer: (
    <svg {...ICON_PROPS} className="h-7 w-7" strokeWidth={2.4}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
  avisos: (
    <svg {...ICON_PROPS}>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  ),
  perfil: (
    <svg {...ICON_PROPS}>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </svg>
  ),
};

/**
 * The fixed bottom bar: five equal slots, so proponer sits exactly in the
 * middle - semana, planes, proponer (center, raised filled button), avisos
 * (with the unread badge) and vos. "explorar" comes back as a tab when
 * search ships (P1). Renders its own spacer so the last bit of every page
 * scrolls clear of the bar.
 */
export function BottomTabBar({ active, communitySlug = null, unreadCount = 0, pendingApprovals = 0, className = "" }: BottomTabBarProps) {
  const base = communitySlug ? `/c/${communitySlug}` : "/";

  const tabs: LinkTab[] = [
    { key: "semana", label: "semana", href: base, icon: ICONS.semana },
    { key: "planes", label: "planes", href: communitySlug ? `${base}/planes/proximos` : "/", icon: ICONS.planes },
    { key: "proponer", label: "proponer", href: communitySlug ? `${base}/propose` : "/", icon: ICONS.proponer },
    { key: "avisos", label: "avisos", href: "/avisos", icon: ICONS.avisos },
    { key: "perfil", label: "vos", href: "/profile", icon: ICONS.perfil },
  ];

  return (
    <>
      <div aria-hidden="true" className="h-[calc(72px+env(safe-area-inset-bottom))] shrink-0 lg:hidden" />
      <nav
        aria-label="navegación principal"
        data-app-nav
        className={`fixed inset-x-0 bottom-0 z-40 mx-auto grid w-full max-w-[480px] grid-cols-5 items-stretch border-t border-line bg-bg-sheet/90 px-1 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:inset-x-auto lg:inset-y-0 lg:left-0 lg:mx-0 lg:flex lg:w-[248px] lg:max-w-none lg:flex-col lg:items-stretch lg:justify-start lg:gap-1 lg:border-t-0 lg:border-r lg:bg-bg-sheet lg:px-4 lg:pt-8 lg:pb-6 ${className}`}
      >
        {/* >= 1024px the same nav is a left sidebar (app/polish.css makes room for it). */}
        <p aria-hidden="true" className="hidden px-3 pb-6 text-[22px] font-bold tracking-tight lg:block">barrio</p>
        {tabs.map((tab) => (
          <TabLink
            key={tab.key}
            tab={tab}
            isActive={active === tab.key}
            unreadCount={tab.key === "avisos" ? unreadCount : 0}
            pendingApprovals={tab.key === "perfil" ? pendingApprovals : 0}
          />
        ))}
      </nav>
    </>
  );
}

function TabLink({ tab, isActive, unreadCount, pendingApprovals }: { tab: LinkTab; isActive: boolean; unreadCount: number; pendingApprovals: number }) {
  const badge = formatUnreadBadge(unreadCount);
  const isCenter = tab.key === "proponer";
  const extra = [badge ? unreadLabel(unreadCount) : null, pendingApprovals > 0 ? `${pendingApprovals} para aprobar` : null].filter(Boolean);
  return (
    <Link
      href={tab.href}
      aria-current={isActive ? "page" : undefined}
      // With unread notices the accessible name spells the count out
      // ("avisos, 3 avisos sin leer"); the visual badge itself is aria-hidden.
      aria-label={extra.length > 0 ? `${tab.label}, ${extra.join(", ")}` : undefined}
      className={`flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-warm lg:min-h-12 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-[15px] ${
        isActive ? "text-text-primary lg:bg-white/8" : "text-text-muted hover:text-text-primary lg:hover:bg-white/5"
      }`}
    >
      <span
        className={`relative flex items-center justify-center ${
          isCenter
            ? `h-11 w-14 -translate-y-2 rounded-full shadow-float ring-4 ring-bg-sheet lg:h-8 lg:w-8 lg:translate-y-0 lg:shadow-none lg:ring-0 ${
                isActive ? "bg-accent-warm text-bg-base" : "bg-white text-bg-base"
              }`
            : "h-8 w-8"
        }`}
      >
        {tab.icon}
        {badge ? (
          <span
            aria-hidden="true"
            data-testid="unread-badge"
            className="absolute -top-1 -right-2 min-w-[18px] rounded-full bg-accent-warm px-1 text-center text-[10px] leading-[18px] font-semibold text-bg-base"
          >
            {badge}
          </span>
        ) : pendingApprovals > 0 ? (
          <span aria-hidden="true" data-testid="approvals-dot" className="absolute top-0 right-0 h-2.5 w-2.5 rounded-full bg-accent-warm ring-2 ring-bg-sheet" />
        ) : null}
      </span>
      <span className={isCenter ? "-mt-1.5 lg:mt-0" : ""}>{tab.label}</span>
    </Link>
  );
}
