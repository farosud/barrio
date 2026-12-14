import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/session-user";
import { parseEventBatch } from "@/lib/suggestions/events";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

/**
 * Card events from the ideas screen (spec section 7).
 * POST /api/c/[slug]/suggestions/events { events: [{ id, kind, reason? }] }
 * iria_on / iria_off also add or remove the member's suggestion_interest row.
 * Everything runs as the member (RLS): rows are their own, and only for
 * suggestions of communities they belong to. iría needs a verified email.
 */
export async function POST(request: Request): Promise<Response> {
  const events = parseEventBatch(await request.json().catch(() => null));
  if (!events) return json({ error: "eventos inválidos" }, 400);

  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) return json({ error: "iniciá sesión" }, 401);

  for (const e of events) {
    if (e.kind === "iria_on") {
      const { error } = await supabase
        .from("suggestion_interest")
        .upsert({ suggestion_id: e.id, user_id: user.id }, { onConflict: "suggestion_id,user_id", ignoreDuplicates: true });
      if (error) return json({ error: "no pudimos guardar tu iría" }, 403);
    } else if (e.kind === "iria_off") {
      const { error } = await supabase.from("suggestion_interest").delete().eq("suggestion_id", e.id).eq("user_id", user.id);
      if (error) return json({ error: "no pudimos guardar" }, 500);
    }
  }

  const { error } = await supabase
    .from("suggestion_events")
    .insert(events.map((e) => ({ user_id: user.id, suggestion_id: e.id, kind: e.kind, reason: e.reason ?? null })));
  if (error) return json({ error: "no pudimos guardar" }, 403);
  return json({ ok: true });
}
