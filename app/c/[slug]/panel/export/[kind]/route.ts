import { createClient } from "@/lib/supabase/server";
import { getCommunityBySlug } from "@/lib/communities/service";
import { buildCommunityExportCsv, exportFileName, isExportKind } from "@/lib/communities/export";
import { canExportCommunity, type MemberRole } from "@/lib/policy";

type RouteParams = { params: Promise<{ slug: string; kind: string }> };

/**
 * P0 gap (3.5, "export data: Admin: Full community export"). A plain GET
 * download, not a Server Action, so it can set content-disposition - same
 * shape as app/profile/export/route.ts's "mis datos" download.
 *
 * This is the independent, second check the task calls for: the panel UI
 * (app/c/[slug]/panel/ajustes/page.tsx) only ever renders these links for
 * an admin, but this route re-verifies the caller is signed in, a member
 * of this exact community, and an admin of it - never trusting that the
 * request came from that UI - before calling anything. Each SQL function
 * behind buildCommunityExportCsv() re-checks is_community_admin() again
 * on top of this, so a direct RPC call (bypassing this route entirely)
 * is refused too. Emails only ever leave the database through those
 * functions; this route never selects auth.users itself.
 */
export async function GET(_request: Request, { params }: RouteParams): Promise<Response> {
  const { slug, kind } = await params;
  if (!isExportKind(kind)) return new Response("no existe esa exportación", { status: 404 });

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  if (!authData.user) return new Response("iniciá sesión", { status: 401 });

  const community = await getCommunityBySlug(supabase, slug);
  if (!community) return new Response("no encontramos esa comunidad", { status: 404 });

  const { data: membershipRow } = await supabase
    .from("memberships")
    .select("role")
    .eq("community_id", community.id)
    .eq("user_id", authData.user.id)
    .maybeSingle();
  const role = membershipRow?.role as MemberRole | undefined;
  if (!role || !canExportCommunity(role)) {
    return new Response("esta exportación es solo para admins", { status: 403 });
  }

  const now = new Date();
  const csv = await buildCommunityExportCsv(supabase, kind, community.id, community.timeZone);
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${exportFileName(kind, community.slug, now, community.timeZone)}"`,
      "cache-control": "no-store",
    },
  });
}
