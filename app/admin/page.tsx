import Link from "next/link";
import { Card } from "@/components/ui/card";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";
import { requirePlatformStaff } from "@/lib/platform-admin/access";
import {
  suspendCommunityAction,
  suspendUserAction,
  unsuspendCommunityAction,
  unsuspendUserAction,
} from "@/lib/platform-admin/actions";
import { adminErrorText, adminOkText } from "@/lib/platform-admin/errors";
import {
  adminReportHref,
  getAdminCommunities,
  getAdminOpenReports,
  searchAdminUsers,
  type AdminCommunity,
} from "@/lib/platform-admin/service";
import { formatPanelDate } from "@/lib/panel/format";
import { DEFAULT_TIME_ZONE } from "@/lib/time/zone";

// Reads the staff member's session, every community and the open reports
// queue per request - never prerendered.
export const instant = false;

type AdminPageProps = {
  searchParams: Promise<{ q?: string; ok?: string; error?: string }>;
};

function CommunityRow({ community }: { community: AdminCommunity }) {
  const suspended = community.suspendedAt !== null;
  return (
    <Card className="space-y-2" data-testid="admin-community-row">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href={`/c/${community.slug}`} className="text-sm font-semibold text-highlight underline">
            {community.name}
          </Link>
          <p className="text-xs text-text-muted">
            {community.memberCount} miembros · {community.plansThisWeek} planes esta semana ·{" "}
            <span data-testid={`open-reports-${community.slug}`}>{community.openReports} reportes abiertos</span>
          </p>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-xs ${
            suspended ? "bg-warning-surface text-warning" : "bg-success-surface text-success"
          }`}
        >
          {suspended ? "suspendida" : "activa"}
        </span>
      </div>

      {suspended ? (
        <form action={unsuspendCommunityAction} className="space-y-2">
          <input type="hidden" name="community_id" value={community.communityId} />
          <TextField
            label="motivo"
            name="reason"
            id={`unsuspend-community-reason-${community.communityId}`}
            required
          />
          <SubmitButton variant="secondary">levantar suspensión</SubmitButton>
        </form>
      ) : (
        <form action={suspendCommunityAction} className="space-y-2">
          <input type="hidden" name="community_id" value={community.communityId} />
          <TextField label="motivo" name="reason" id={`suspend-community-reason-${community.communityId}`} required />
          <SubmitButton variant="secondary">suspender comunidad</SubmitButton>
        </form>
      )}
    </Card>
  );
}

/**
 * Ticket p0g-11 (spec 3.22): the staff-only platform admin area. Every
 * section is read through a staff-gated SECURITY DEFINER function
 * (lib/platform-admin/service.ts) - requirePlatformStaff() 404s anyone
 * else before any of this ever renders.
 */
export default async function AdminPage({ searchParams }: AdminPageProps) {
  const { q, ok, error } = await searchParams;
  const ctx = await requirePlatformStaff();
  const [communities, reports] = await Promise.all([
    getAdminCommunities(ctx.supabase),
    getAdminOpenReports(ctx.supabase),
  ]);
  const query = (q ?? "").trim();
  const userResults = query ? await searchAdminUsers(ctx.supabase, query) : [];

  return (
    <main className="flex-1 space-y-6 px-5 pt-6 pb-10">
      <header className="space-y-1">
        <p className="font-mono text-xs tracking-widest text-text-muted uppercase">equipo de barrio</p>
        <h1 className="text-2xl font-semibold tracking-tight lowercase">panel de administración</h1>
      </header>

      <FormNotice message={adminOkText(ok)} />
      <FormError message={adminErrorText(error)} />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight lowercase">comunidades</h2>
        {communities.length === 0 ? (
          <p className="text-sm text-text-muted">todavía no hay comunidades.</p>
        ) : (
          <div className="space-y-3">
            {communities.map((community) => (
              <CommunityRow key={community.communityId} community={community} />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight lowercase">reportes abiertos</h2>
        {reports.length === 0 ? (
          <p className="text-sm text-text-muted">no hay reportes abiertos en toda la plataforma.</p>
        ) : (
          <div className="space-y-3">
            {reports.map((report) => {
              const href = adminReportHref(report);
              return (
                <Card key={report.reportId} className="space-y-1" data-testid="admin-report-row">
                  <p className="text-sm font-semibold">
                    {href ? (
                      <Link href={href} className="text-highlight underline">
                        {report.targetLabel || "contenido reportado"}
                      </Link>
                    ) : (
                      report.targetLabel || "contenido reportado"
                    )}
                  </p>
                  <p className="text-xs text-text-muted">
                    {report.communityName ?? "sin comunidad"} · {report.reason} ·{" "}
                    {formatPanelDate(report.createdAt, DEFAULT_TIME_ZONE)}
                  </p>
                  {report.details ? <p className="text-sm text-text-primary">{report.details}</p> : null}
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight lowercase">buscar personas</h2>
        <form action="/admin" method="get" className="flex gap-2">
          <TextField label="nombre" name="q" id="admin-user-search" defaultValue={query} placeholder="nombre y apellido" />
          <SubmitButton className="self-end">buscar</SubmitButton>
        </form>

        {query && userResults.length === 0 ? <p className="text-sm text-text-muted">no encontramos a nadie con ese nombre.</p> : null}

        <div className="space-y-3">
          {userResults.map((person) => {
            const suspended = person.platformSuspendedAt !== null;
            return (
              <Card key={person.userId} className="space-y-2" data-testid="admin-user-row">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold">{person.displayName || "sin nombre"}</p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      suspended ? "bg-warning-surface text-warning" : "bg-success-surface text-success"
                    }`}
                  >
                    {suspended ? "suspendida" : "activa"}
                  </span>
                </div>

                {suspended ? (
                  <form action={unsuspendUserAction} className="space-y-2">
                    <input type="hidden" name="user_id" value={person.userId} />
                    <input type="hidden" name="q" value={query} />
                    <TextField label="motivo" name="reason" id={`unsuspend-user-reason-${person.userId}`} required />
                    <SubmitButton variant="secondary">levantar suspensión</SubmitButton>
                  </form>
                ) : (
                  <form action={suspendUserAction} className="space-y-2">
                    <input type="hidden" name="user_id" value={person.userId} />
                    <input type="hidden" name="q" value={query} />
                    <TextField label="motivo" name="reason" id={`suspend-user-reason-${person.userId}`} required />
                    <SubmitButton variant="secondary">suspender persona</SubmitButton>
                  </form>
                )}
              </Card>
            );
          })}
        </div>
      </section>
    </main>
  );
}
