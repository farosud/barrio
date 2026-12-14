import type { createClient } from "@/lib/supabase/server";
import { COVER_BUCKET, isCoverPath } from "./cover";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

const SIGNED_URL_SECONDS = 60 * 60;

/**
 * The covers bucket is private, so an uploaded cover is shown through a
 * one-hour signed URL made with the viewer's own session - the read policy
 * (community members only) decides whether they get one. Anything in
 * cover_url that is not an uploaded cover path (an old or imported value) is
 * not shown at all.
 */
export async function getCoverSignedUrl(supabase: SupabaseServerClient, coverUrl: string | null): Promise<string | null> {
  if (!isCoverPath(coverUrl)) return null;
  const { data } = await supabase.storage.from(COVER_BUCKET).createSignedUrl(coverUrl, SIGNED_URL_SECONDS);
  return data?.signedUrl ?? null;
}
