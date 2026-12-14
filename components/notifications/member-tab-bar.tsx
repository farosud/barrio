import { BottomTabBar, type BottomTabBarProps } from "@/components/ui/bottom-tab-bar";
import { getPendingApprovalCount } from "@/lib/approvals/pending-count";
import { getUnreadCount } from "@/lib/notifications/inbox-service";

/**
 * The bottom tab bar every signed-in page renders (ticket 021): the plain
 * BottomTabBar plus the member's unread-notice badge on "vos" and, for
 * organizers and admins, a dot for plans waiting for approval. This server
 * component is the one shared way a page gets those counts - pages render
 * <MemberTabBar /> and never query them themselves.
 */
export async function MemberTabBar(props: Omit<BottomTabBarProps, "unreadCount" | "pendingApprovals">) {
  const [unreadCount, pendingApprovals] = await Promise.all([getUnreadCount(), getPendingApprovalCount()]);
  return <BottomTabBar {...props} unreadCount={unreadCount} pendingApprovals={pendingApprovals} />;
}
