import { FeedSkeleton } from "@/components/ui/skeleton";

/** Shown while a community page loads; sections with their own skeleton (plan, panel, lists) override it. */
export default function Loading() {
  return <FeedSkeleton />;
}
