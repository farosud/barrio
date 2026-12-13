import Link from "next/link";
import { PanelShell } from "@/components/panel/panel-shell";
import { Card } from "@/components/ui/card";
import { roleLabel } from "@/lib/communities/role-labels";
import { requirePanelAccess } from "@/lib/panel/access";
import { formatPanelDateTime, historyKindLabel } from "@/lib/panel/format";
import { listJoinRequests } from "@/lib/communities/join";
import { getCommunitySettings, getPanelCounts, getPanelHistory, type HistoryEntry } from "@/lib/panel/service";
import type { MemberRole } from "@/lib/policy";

// Reads the member's session and the community's counts per request - never prerendered.
export const instant = false;

type PanelPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
};

function historyLine(entry: HistoryEntry): string {
  const actor = entry.actorName ?? "alguien";
  const target = entry.targetName ?? "";
  if (entry.kind === "role_change") {
    const from = roleLabel(entry.details?.from as MemberRole);
    const to = roleLabel(entry.details?.to as MemberRole);
    if (entry.details?.automatic) return `automático: ${target} pasó de ${from} a ${to}`;
    return `${actor} cambió a ${target}: ${from} → ${to}`;
  }
  return `${actor} · ${historyKindLabel(entry.kind)}${target ? ` · ${target}` : ""}`;
}

/**
 * Ticket 023: panel home for organizers and admins - the numbers that need
 * attention, links to the four tools (approvals already existed, ticket
 * 007), and the latest entries of the audit trail.
 */
export default async function PanelHomePage({ params, searchParams }: PanelPageProps) {
  const { slug } = await params;
  const { ok, error } = await searchParams;
  const ctx = await requirePanelAccess(slug);
  const [counts, history, settings] = await Promise.all([
    getPanelCounts(ctx.supabase, ctx.communityId),
    getPanelHistory(ctx.supabase, ctx.communityId, 15),
    getCommunitySettings(ctx.supabase, ctx.communityId),
  ]);
  const pendingRequests =
    settings?.accessMode === "request" ? (await listJoinRequests(ctx.supabase, ctx.communityId)).length : 0;
  const base = `/c/${slug}/panel`;

  return (
    <PanelShell ctx={ctx} active="inicio" title="panel" ok={ok} error={error}>
      <div className="grid grid-cols-2 gap-3">
        <Link href={`/c/${slug}/queue`}>
          <Card className="space-y-1">
            <p className="text-sm font-semibold">para aprobar</p>
            <p className="text-xs text-text-muted">planes propuestos esperando tu OK</p>
          </Card>
        </Link>
        <Link href={`${base}/reportes`}>
          <Card className="space-y-1">
            <p className="text-sm font-semibold">reportes</p>
            <p className="text-xs text-text-muted" data-testid="open-reports">
              {counts.openReports} abiertos
            </p>
          </Card>
        </Link>
        <Link href={`${base}/miembros`}>
          <Card className="space-y-1">
            <p className="text-sm font-semibold">miembros</p>
            <p className="text-xs text-text-muted">
              {counts.members} personas{counts.suspended > 0 ? ` · ${counts.suspended} suspendidas` : ""}
            </p>
          </Card>
        </Link>
        <Link href={`${base}/invitaciones`}>
          <Card className="space-y-1">
            <p className="text-sm font-semibold">invitaciones</p>
            <p className="text-xs text-text-muted">{counts.activeInvites} links activos</p>
          </Card>
        </Link>
        {settings?.accessMode === "request" ? (
          // Ticket 019's request queue (and the question admins set) lives at /solicitudes; the panel only links to it.
          <Link href={`/c/${slug}/solicitudes`} className="col-span-2">
            <Card className="space-y-1" data-testid="join-requests-link">
              <p className="text-sm font-semibold">solicitudes de ingreso</p>
              <p className="text-xs text-text-muted">
                {pendingRequests} {pendingRequests === 1 ? "pendiente" : "pendientes"} · aprobá o rechazá a quienes piden entrar
              </p>
            </Card>
          </Link>
        ) : null}
      </div>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold lowercase">últimos movimientos</h2>
        {history.length === 0 ? <p className="text-sm text-text-muted">todavía no hubo movimientos.</p> : null}
        {history.map((entry) => (
          <Card key={`${entry.kind}-${entry.entryId}`} className="space-y-1">
            <p className="text-sm text-text-primary">{historyLine(entry)}</p>
            {entry.reason ? <p className="text-xs text-text-muted">{entry.reason}</p> : null}
            <p className="text-xs text-text-muted">{formatPanelDateTime(entry.createdAt, ctx.communityTimeZone)}</p>
          </Card>
        ))}
      </section>
    </PanelShell>
  );
}
