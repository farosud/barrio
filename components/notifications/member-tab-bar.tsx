import { BottomTabBar, type BottomTabBarProps } from "@/components/ui/bottom-tab-bar";
import { getUnreadCount } from "@/lib/notifications/inbox-service";

/**
 * The bottom tab bar every signed-in page renders (ticket 021): the plain
 * BottomTabBar plus the member's unread-notice badge on "vos". This server
 * component is the one shared way a page gets the count - pages render
 * <MemberTabBar /> exactly as they rendered <BottomTabBar /> and never
 * query notifications themselves.
 */
export async function MemberTabBar(props: Omit<BottomTabBarProps, "unreadCount">) {
  const unreadCount = await getUnreadCount();
  return <BottomTabBar {...props} unreadCount={unreadCount} />;
}
