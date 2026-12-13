import { createClient } from "@/lib/supabase/server";
import { NOTIFICATION_PREFERENCE_TYPES, type NotificationPreferenceType } from "@/lib/notifications/types";
import { getUnsubscribeSecret } from "@/lib/notifications/unsubscribe-token";

/**
 * The unsubscribe link every email carries (ticket 010) - no login
 * required, by design. `?u=<user id>&type=<preference type>&s=<hmac
 * token>`. The route reads UNSUBSCRIBE_TOKEN_SECRET from env and passes it
 * to unsubscribe_via_token() as a call argument - the function re-verifies
 * the HMAC itself rather than trusting this route blindly (see that
 * migration's comment for why that's safe and necessary).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const userId = url.searchParams.get("u") ?? "";
  const type = url.searchParams.get("type") ?? "";
  const token = url.searchParams.get("s") ?? "";

  if (!userId || !token || !NOTIFICATION_PREFERENCE_TYPES.includes(type as NotificationPreferenceType)) {
    return new Response("link de baja inválido.", { status: 400 });
  }

  const supabase = await createClient();
  const secret = getUnsubscribeSecret(process.env);

  const { data, error } = await supabase.rpc("unsubscribe_via_token", {
    p_user_id: userId,
    p_type: type,
    p_secret: secret,
    p_token: token,
  });

  if (error || !data) {
    return new Response("este link de baja no es válido o ya venció.", { status: 400 });
  }

  return new Response("listo, te dimos de baja de ese tipo de aviso por email. seguís viéndolo en barrio.", {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
