import { PanelShell } from "@/components/panel/panel-shell";
import { StatTile } from "@/components/panel/stat-tile";
import { ButtonLink } from "@/components/ui/button-link";
import { EmptyState } from "@/components/ui/empty-state";
import { ListRow } from "@/components/ui/list-row";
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
 * Ticket 023 + design-08 (mockup 09): panel home for organizers and admins.
 * Four stat tiles with the counts that matter, then one row per thing that
 * needs a person, links to the two smaller tools, and the latest entries of
 * the audit trail.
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
  const showRequests = settings?.accessMode === "request" || pendingRequests > 0;
  const base = `/c/${slug}/panel`;

  return (
    <PanelShell ctx={ctx} active="inicio" title="panel" ok={ok} error={error}>
      <div className="grid grid-cols-2 gap-3">
        <StatTile
          href={`/c/${slug}/queue`}
          value={pendingApprovals}
          label="para aprobar"
          note={pendingApprovals === 0 ? "nada esperando tu OK" : pendingApprovals === 1 ? "plan esperando tu OK" : "planes esperando tu OK"}
          attention={pendingApprovals > 0}
          noteTestId="pending-approvals"
        />
        {showRequests ? (
          // Ticket 019's request queue (and the question admins set) lives at /solicitudes; the panel only links to it.
          <StatTile
            href={`/c/${slug}/solicitudes`}
            value={pendingRequests}
            label="solicitudes"
            note={pendingRequests === 0 ? "ninguna pendiente" : pendingRequests === 1 ? "pendiente" : "pendientes"}
            attention={pendingRequests > 0}
            noteTestId="pending-requests"
            testId="join-requests-link"
          />
        ) : null}
        <StatTile
          href={`/c/${slug}/tandas`}
          value={waves.length}
          label="tandas"
          note={
            waves.length === 0
              ? "todavía no hay tandas"
              : plural(openWaves, "abierta", "abiertas") + " · " + plural(scheduledWaves, "programada", "programadas")
          }
          noteTestId="wave-counts"
          testId="waves-link"
        />
        <StatTile
          href={`${base}/miembros`}
          value={counts.members}
          label="miembros"
          note={counts.suspended > 0 ? plural(counts.suspended, "suspendida", "suspendidas") : "activos"}
        />
        {!showRequests ? (
          <StatTile
            href={`${base}/reportes`}
            value={counts.openReports}
            label="reportes"
            note={counts.openReports === 1 ? "abierto" : "abiertos"}
            attention={counts.openReports > 0}
            noteTestId="open-reports"
          />
        ) : null}
      </div>

      {pendingApprovals > 0 || pendingRequests > 0 || counts.openReports > 0 ? (
        <section aria-label="para atender" className="space-y-1">
          <h2 className="text-heading lowercase">para atender</h2>
          <ul className="divide-y divide-line">
            {pendingApprovals > 0 ? (
              <li>
                <ListRow
                  title={plural(pendingApprovals, "plan espera aprobación", "planes esperan aprobación")}
                  trailing={
                    <ButtonLink href={`/c/${slug}/queue`} variant="primary" size="md">
                      revisar
                    </ButtonLink>
                  }
                />
              </li>
            ) : null}
            {pendingRequests > 0 ? (
              <li>
                <ListRow
                  title={plural(pendingRequests, "persona pide entrar", "personas piden entrar")}
                  trailing={
                    <ButtonLink href={`/c/${slug}/solicitudes`} variant="secondary" size="md">
                      revisar
                    </ButtonLink>
                  }
                />
              </li>
            ) : null}
            {counts.openReports > 0 ? (
              <li>
                <ListRow
                  title={plural(counts.openReports, "reporte abierto", "reportes abiertos")}
                  trailing={
                    <ButtonLink href={`${base}/reportes`} variant="secondary" size="md">
                      ver
                    </ButtonLink>
                  }
                />
              </li>
            ) : null}
          </ul>
        </section>
      ) : null}

      <ul className="divide-y divide-line">
        {showRequests ? (
          <li>
            <ListRow
              href={`${base}/reportes`}
              title="reportes"
              meta={<span data-testid="open-reports">{plural(counts.openReports, "abierto", "abiertos")}</span>}
            />
          </li>
        ) : null}
        <li>
          <ListRow href={`${base}/invitaciones`} title="invitaciones" meta={plural(counts.activeInvites, "link activo", "links activos")} />
        </li>
      </ul>

      <section className="space-y-2">
        <h2 className="text-heading lowercase">últimos movimientos</h2>
        {history.length === 0 ? (
          <EmptyState title="todavía no hubo movimientos" description="los cambios de rol, suspensiones y ajustes van a aparecer acá." />
        ) : (
          <ul className="divide-y divide-line">
            {history.map((entry) => (
              <li key={`${entry.kind}-${entry.entryId}`} className="space-y-0.5 py-3">
                <p className="text-body text-text-primary">{historySentence(entry)}</p>
                {historyReason(entry) ? <p className="text-caption text-text-tertiary">{historyReason(entry)}</p> : null}
                <p className="text-caption text-text-tertiary">{formatPanelDateTime(entry.createdAt, ctx.communityTimeZone)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </PanelShell>
  );
}
