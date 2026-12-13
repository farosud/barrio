"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { calendarFeedUrl } from "./tokens";
import { revokeCalendarFeedToken, rotateCalendarFeedToken } from "./feed-service";

async function requireUserId(): Promise<{ supabase: Awaited<ReturnType<typeof createClient>>; userId: string }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");
  return { supabase, userId: data.user.id };
}

/**
 * Called directly from the client component on /profile/calendar (not a
 * <form action>) because the plaintext token only ever exists for this one
 * response - it has to land in React state to be shown and copied, not in
 * a redirect URL (which would otherwise leak it into browser history and
 * server logs).
 */
export async function rotateCalendarFeedTokenAction(origin: string): Promise<{ feedUrl: string }> {
  const { supabase, userId } = await requireUserId();
  const token = await rotateCalendarFeedToken(supabase, userId);
  // The status line is server-rendered; refresh it so it stops saying "todavía no generaste un link" beside the new one.
  revalidatePath("/profile/calendar");
  return { feedUrl: calendarFeedUrl(origin, token) };
}

export async function revokeCalendarFeedTokenAction(): Promise<void> {
  const { supabase, userId } = await requireUserId();
  await revokeCalendarFeedToken(supabase, userId);
  redirect("/profile/calendar?revoked=1");
}
