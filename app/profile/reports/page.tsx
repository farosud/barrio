import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { listMyReports } from "@/lib/safety/reports";
import { REPORT_REASONS } from "@/lib/safety/report-reasons";
import { reportStatusLabel } from "@/lib/safety/report-status";
import { BackBar } from "@/components/ui/page-header";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { getMemberCommunities } from "@/lib/communities/service";

// Reads the member's session and their own reports per request - never prerendered.
export const instant = false;

const REASON_LABEL = new Map<string, string>(REPORT_REASONS.map((r) => [r.value, r.label]));
const TARGET_TYPE_LABEL: Record<string, string> = { event: "un plan", user: "una persona", feedback: "un comentario" };

/**
 * "mis reportes" (ticket 016): every report the member filed, newest
 * first, with its status - the reports RLS policy ("reports read own
 * reports", ticket 002) already restricts this to the reporter's own
 * rows, so no new policy or function was needed to read it.
 */
export default async function MyReportsPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");
  const communities = await getMemberCommunities(supabase, data.user.id);

  const reports = await listMyReports(supabase, data.user.id);

  return (
    <div className="flex flex-1 flex-col">
      <BackBar href={"/profile"} />
      <main className="flex-1 space-y-4 px-[22px] pt-2 pb-10">
        <header className="space-y-1">
          <h1 className="text-title-detail lowercase">mis reportes</h1>
          <p className="text-text-tertiary">son confidenciales - solo los vemos vos y quienes organizan la comunidad.</p>
        </header>

        {reports.length === 0 ? (
          <EmptyState title="todavía no reportaste nada" description="si algo no está bien, reportalo desde el plan o el perfil. los reportes son confidenciales." />
        ) : (
          <div className="space-y-3">
            {reports.map((report) => (
              <Card key={report.id} className="space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-label">
                    reportaste {TARGET_TYPE_LABEL[report.targetType] ?? report.targetType}
                  </p>
                  <span className="rounded-full bg-bg-sheet px-3 py-1 text-caption text-text-tertiary">
                    {reportStatusLabel(report.status)}
                  </span>
                </div>
                <p className="text-secondary text-text-secondary">{REASON_LABEL.get(report.reason) ?? report.reason}</p>
                {report.details ? <p className="text-secondary text-text-primary">{report.details}</p> : null}
                <p className="text-caption text-text-tertiary">{new Date(report.createdAt).toLocaleDateString("es-AR")}</p>
              </Card>
            ))}
          </div>
        )}

        <Link href="/profile" className="block text-secondary text-text-secondary underline">
          volver a tu perfil
        </Link>
      </main>
      <MemberTabBar active="perfil" communitySlug={communities[0]?.slug ?? null} />
    </div>
  );
}
