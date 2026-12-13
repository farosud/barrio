import { createClient } from "@/lib/supabase/server";
import { buildMyDataExport, exportFileName } from "@/lib/profile/export";

// P0 gap: "descargar mis datos". A JSON file with the member's own rows, read with their own session (RLS).
export async function GET(): Promise<Response> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return new Response("iniciá sesión", { status: 401 });

  const now = new Date();
  const body = await buildMyDataExport(supabase, data.user.id, now);
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="' + exportFileName(now) + '"',
      "cache-control": "no-store",
    },
  });
}
