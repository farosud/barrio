import Link from "next/link";
import { formatUnreadBadge, unreadLabel } from "@/lib/notifications/inbox";

/** Everything the tab bar can mark active. Pages that aren't one of these
 * four (event detail, queue, invites, feedback) pass no `active` at all -
 * highlighting the closest guess would just as often be wrong (see
 * docs/STATUS.md, ticket 015). */
export type BottomTabKey = "semana" | "mis-planes" | "proponer" | "perfil";

export type BottomTabBarProps = {
  active?: BottomTabKey;
  /** The community to link into - null/omitted (e.g. /profile, or a member
   * with no community yet) falls every link here back to "/", which
   * app/page.tsx already sends to the right place. */
  communitySlug?: string | null;
  /** Unread notices in the member's inbox (ticket 021), shown as a badge
   * on "vos". Pages don't pass this themselves: they render
   * components/notifications/member-tab-bar.tsx, which reads it once. */
  unreadCount?: number;
  className?: string;
};

type LinkTab = { key: BottomTabKey; label: string; href: string; unreadCount?: number };

const TAB_CLASSNAME =
  "flex flex-1 flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-warm";

/**
 * Order: semana, mis planes, proponer, explorar (disabled - P1), vos.
 * explorar has no route yet (search/discovery is explicitly out of scope
 * for ticket 015), so it renders as a disabled, non-focusable label with
 * a "pronto" tag instead of a dead or fake link.
 */
export function BottomTabBar({ active, communitySlug = null, unreadCount = 0, className = "" }: BottomTabBarProps) {
  const base = communitySlug ? `/c/${communitySlug}` : "/";

  const tabs: LinkTab[] = [
    { key: "semana", label: "semana", href: base },
    { key: "mis-planes", label: "mis planes", href: communitySlug ? `${base}/planes/proximos` : "/" },
    { key: "proponer", label: "proponer", href: communitySlug ? `${base}/propose` : "/" },
    { key: "perfil", label: "vos", href: "/profile", unreadCount },
  ];

  return (
    <nav
      aria-label="navegación principal"
      className={`flex items-center justify-between border-t border-white/10 bg-bg-sheet px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] ${className}`}
    >
      <TabLink tab={tabs[0]} isActive={active === tabs[0].key} />
      <TabLink tab={tabs[1]} isActive={active === tabs[1].key} />
      <span aria-disabled="true" className={`${TAB_CLASSNAME} text-text-muted/50`}>
        <span>explorar</span>
        <span className="text-[10px] font-normal text-text-muted/70">pronto</span>
      </span>
      <TabLink tab={tabs[2]} isActive={active === tabs[2].key} />
      <TabLink tab={tabs[3]} isActive={active === tabs[3].key} />
    </nav>
  );
}

function TabLink({ tab, isActive }: { tab: LinkTab; isActive: boolean }) {
  const unread = tab.unreadCount ?? 0;
  const badge = formatUnreadBadge(unread);
  return (
    <Link
      href={tab.href}
      aria-current={isActive ? "page" : undefined}
      // With unread notices the accessible name spells the count out
      // ("vos, 3 avisos sin leer"); the visual badge itself is aria-hidden.
      aria-label={badge ? `${tab.label}, ${unreadLabel(unread)}` : undefined}
      className={`${TAB_CLASSNAME} ${isActive ? "text-highlight" : "text-text-muted"}`}
    >
      <span className="relative">
        {tab.label}
        {badge ? (
          <span
            aria-hidden="true"
            data-testid="unread-badge"
            className="absolute -top-2 -right-5 min-w-[18px] rounded-full bg-accent-warm px-1 text-center text-[10px] leading-[18px] font-semibold text-bg-base"
          >
            {badge}
          </span>
        ) : null}
      </span>
    </Link>
  );
}
