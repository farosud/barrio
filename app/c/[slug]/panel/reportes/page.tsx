import Link from "next/link";
import { PanelShell } from "@/components/panel/panel-shell";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Chip } from "@/components/ui/chip";
import { TextareaField } from "@/components/ui/textarea";
import { requirePanelAccess } from "@/lib/panel/access";
import { formatPanelDateTime } from "@/lib/panel/format";
import { memberLabel } from "@/lib/profile/labels";
import { setReportStatusAction } from "@/lib/panel/actions";
import { getReportQueue, type PanelReport } from "@/lib/panel/service";
import { REPORT_REASONS } from "@/lib/safety/report-reasons";
import { reportStatusLabel } from "@/lib/safety/report-status";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads the member's session and the report queue per request - never prerendered.
export const instant = false;

type ReportsPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ estado?: string; ok?: string; error?: string }>;
};

const FILTERS = [
  { value: "abiertos", label: "abiertos" },
  { value: "resuelto", label: "resueltos" },
  { value: "todos", label: "todos" },
] as const;

function reasonLabel(value: string): string {
  return REPORT_REASONS.find((reason) => reason.value === value)?.label ?? value;
}

function ReportCard({ report, slug, timeZone }: { report: PanelReport; slug: string; timeZone: string }) {
  const targetHref =
    report.targetType === "event" ? `/c/${slug}/events/${report.targetId}` : `/c/${slug}/members/${report.targetId}`;
  return (
    <Card className="space-y-2" data-testid="report-card">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-row">
            {report.targetType === "event" ? "plan" : "persona"}:{" "}
            <Link href={targetHref} className="text-highlight underline">
              {memberLabel(report.targetLabel)}
            </Link>
          </p>
          <p className="text-caption text-text-tertiary">
            {reasonLabel(report.reason)} · de {memberLabel(report.reporterName)} ·{" "}
            {formatPanelDateTime(report.createdAt, timeZone)}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1 text-caption">
          <Badge tone={report.status === "resuelto" ? "success" : report.status === "en_revision" ? "warning" : "neutral"}>{reportStatusLabel(report.status)}</Badge>
          {report.adminOnly ? <span className="text-warning">solo admins</span> : null}
        </div>
      </div>
      {report.details ? <p className="text-secondary text-text-primary">{report.details}</p> : null}

      {report.status === "resuelto" ? (
        <p className="text-secondary text-text-secondary">nota: {report.resolutionNote}</p>
      ) : (
        <div className="space-y-2">
          {report.status === "recibido" ? (
            <form action={setReportStatusAction}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="report_id" value={report.reportId} />
              <input type="hidden" name="status" value="en_revision" />
              <SubmitButton variant="secondary">
                marcar en revisión
              </SubmitButton>
            </form>
          ) : null}
          <form action={setReportStatusAction} className="space-y-2">
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="report_id" value={report.reportId} />
            <input type="hidden" name="status" value="resuelto" />
            <TextareaField label="nota de resolución" name="note" id={`note-${report.reportId}`} rows={2} required placeholder="qué hicimos" />
            <label className="flex items-start gap-2 text-secondary text-text-primary">
              <input type="checkbox" name="upheld" className="mt-1" />
              <span>
                se confirmó el reporte
                <span className="block text-caption text-text-tertiary">
                  si es de seguridad y la persona es host de confianza, deja de serlo. una vez resuelto ya no se cambia.
                </span>
              </span>
            </label>
            <SubmitButton variant="primary">
              resolver
            </SubmitButton>
          </form>
        </div>
      )}
    </Card>
  );
}

/**
 * Ticket 023: reports queue (spec 3.16, mockup 09). get_report_queue()
 * already leaves out what the caller must not see - reports about an
 * organizer or admin for organizers, and any report about the caller - so
 * this page just renders what it gets. Status changes go through
 * set_report_status(), which logs who and when.
 */
export default async function PanelReportsPage({ params, searchParams }: ReportsPageProps) {
  const { slug } = await params;
  const { estado, ok, error } = await searchParams;
  const ctx = await requirePanelAccess(slug);
  const filter = FILTERS.find((f) => f.value === estado)?.value ?? "abiertos";
  const all = await getReportQueue(ctx.supabase, ctx.communityId);
  const reports =
    filter === "abiertos" ? all.filter((r) => r.status !== "resuelto") : filter === "resuelto" ? all.filter((r) => r.status === "resuelto") : all;

  return (
    <PanelShell ctx={ctx} active="reportes" title="reportes" ok={ok} error={error}>
      <div className="flex flex-wrap gap-2" role="group" aria-label="filtrar reportes">
        {FILTERS.map((f) => (
          <Link key={f.value} href={`/c/${slug}/panel/reportes?estado=${f.value}`}>
            <Chip selected={f.value === filter} tabIndex={-1}>
              {f.label}
            </Chip>
          </Link>
        ))}
      </div>
      {reports.length === 0 ? <EmptyState title="no hay reportes acá" description="cuando alguien reporte un plan o una persona, lo ves en esta lista." /> : null}
      <div className="space-y-3">
        {reports.map((report) => (
          <ReportCard key={report.reportId} report={report} slug={slug} timeZone={ctx.communityTimeZone} />
        ))}
      </div>
    </PanelShell>
  );
}
