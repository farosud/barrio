import Link from "next/link";
import { PanelShell } from "@/components/panel/panel-shell";
import { Card } from "@/components/ui/card";
import { listApprovalQueue } from "@/lib/approvals/service";
import { requirePanelAccess } from "@/lib/panel/access";
import { formatPanelDateTime, historyReason, historySentence } from "@/lib/panel/format";
import { listJoinRequests } from "@/lib/communities/join";
import { getCommunitySettings, getPanelCounts, getPanelHistory } from "@/lib/panel/service";
import { listWaves } from "@/lib/waves/service";

function plural(count: number, one: string, many: string): string {
  return count + " " + (count === 1 ? one : many);
}

// Reads the member's session and the community's counts per request - never prerendered.
export const instant = false;

type PanelPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
};

/**
 * Ticket 023: panel home for organizers and admins - the numbers that need
 * attention, links to the four tools (approvals already existed, ticket
 * 007), and the latest entries of the audit trail.
 */
export default async function PanelHomePage({ params, searchParams }: PanelPageProps) {
  const { slug } = await params;
  const { ok, error } = await searchParams;
  const ctx = await requirePanelAccess(slug);
  const [counts, history, settings, approvals, requests, waves] = await Promise.all([
    getPanelCounts(ctx.supabase, ctx.communityId),
    getPanelHistory(ctx.supabase, ctx.communityId, 15),
    getCommunitySettings(ctx.supabase, ctx.communityId),
    listApprovalQueue(ctx.supabase, ctx.communityId),
    listJoinRequests(ctx.supabase, ctx.communityId),
    listWaves(ctx.supabase, ctx.communityId),
  ]);
  const pendingApprovals = approvals.length;
  const pendingRequests = requests.length;
  const openWaves = waves.filter((wave) => wave.status === "open").length;
  const scheduledWaves = waves.filter((wave) => wave.status === "scheduled").length;
  const base = `/c/${slug}/panel`;

  return (
    <PanelShell ctx={ctx} active="inicio" title="panel" ok={ok} error={error}>
      <div className="grid grid-cols-2 gap-3">
        <Link href={`/c/${slug}/queue`}>
          <Card className="space-y-1">
            <p className="text-sm font-semibold">para aprobar</p>
            <p className="text-xs text-text-muted" data-testid="pending-approvals">
              {pendingApprovals === 0 ? "nada esperando tu OK" : plural(pendingApprovals, "plan esperando tu OK", "planes esperando tu OK")}
            </p>
          </Card>
        </Link>
        <Link href={`${base}/reportes`}>
          <Card className="space-y-1">
            <p className="text-sm font-semibold">reportes</p>
            <p className="text-xs text-text-muted" data-testid="open-reports">
              {plural(counts.openReports, "abierto", "abiertos")}
            </p>
          </Card>
        </Link>
        <Link href={`${base}/miembros`}>
          <Card className="space-y-1">
            <p className="text-sm font-semibold">miembros</p>
            <p className="text-xs text-text-muted">
              {plural(counts.members, "persona", "personas")}
              {counts.suspended > 0 ? " · " + plural(counts.suspended, "suspendida", "suspendidas") : ""}
            </p>
          </Card>
        </Link>
        <Link href={`${base}/invitaciones`}>
          <Card className="space-y-1">
            <p className="text-sm font-semibold">invitaciones</p>
            <p className="text-xs text-text-muted">{plural(counts.activeInvites, "link activo", "links activos")}</p>
          </Card>
        </Link>
        {settings?.accessMode === "request" || pendingRequests > 0 ? (
          // Ticket 019's request queue (and the question admins set) lives at /solicitudes; the panel only links to it.
          <Link href={`/c/${slug}/solicitudes`} className="col-span-2">
            <Card className="space-y-1" data-testid="join-requests-link">
              <p className="text-sm font-semibold">solicitudes de ingreso</p>
              <p className="text-xs text-text-muted" data-testid="pending-requests">
                {plural(pendingRequests, "pendiente", "pendientes")} · aprobá o rechazá a quienes piden entrar
              </p>
            </Card>
          </Link>
        ) : null}
        <Link href={`/c/${slug}/tandas`} className="col-span-2">
          <Card className="space-y-1" data-testid="waves-link">
            <p className="text-sm font-semibold">tandas</p>
            <p className="text-xs text-text-muted" data-testid="wave-counts">
              {waves.length === 0
                ? "todavía no hay tandas"
                : plural(openWaves, "abierta", "abiertas") + " · " + plural(scheduledWaves, "programada", "programadas")}
            </p>
          </Card>
        </Link>
      </div>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold lowercase">últimos movimientos</h2>
        {history.length === 0 ? <p className="text-sm text-text-muted">todavía no hubo movimientos.</p> : null}
        {history.map((entry) => (
          <Card key={`${entry.kind}-${entry.entryId}`} className="space-y-1">
            <p className="text-sm text-text-primary">{historySentence(entry)}</p>
            {historyReason(entry) ? <p className="text-xs text-text-muted">{historyReason(entry)}</p> : null}
            <p className="text-xs text-text-muted">{formatPanelDateTime(entry.createdAt, ctx.communityTimeZone)}</p>
          </Card>
        ))}
      </section>
    </PanelShell>
  );
}
