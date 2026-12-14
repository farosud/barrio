// P0G-13: spec 3.10's "Monday 9:00 local" for the weekly digest. "Local"
// resolves the same way the push quiet-hours follow-up note
// (lib/push/quiet-hours.ts) describes it should: the community's own time
// zone, unless the member's profile has set one of their own, in which case
// the profile wins. Pure - no fallback invented beyond what's given.
export function resolveMemberTimeZone(communityTimeZone: string, profileTimeZone: string | null | undefined): string {
  const override = profileTimeZone?.trim();
  return override ? override : communityTimeZone;
}
