import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { BackBar } from "@/components/ui/page-header";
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

function plural(count: number, one: string, many: string): string {
  return count + " " + (count === 1 ? one : many);
}

/** The rare, serious action sits behind a 44px row so a screen of cards is not a screen of empty "motivo" fields. */
function SuspendDisclosure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="rounded-2xl bg-bg-raised">
      <summary className="flex min-h-11 cursor-pointer list-none items-center px-4 text-sm font-semibold text-text-sub [&::-webkit-details-marker]:hidden">
        {label}
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}

function StatusBadge({ suspended }: { suspended: boolean }) {
  return <Badge tone={suspended ? "warning" : "success"}>{suspended ? "suspendida" : "activa"}</Badge>;
}

function CommunityRow({ community }: { community: AdminCommunity }) {
  const suspended = community.suspendedAt !== null;
  return (
    <Card className="space-y-3" data-testid="admin-community-row">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            href={`/c/${community.slug}`}
            className="relative text-[16px] font-semibold text-text-primary underline-offset-4 after:absolute after:inset-x-0 after:-inset-y-3 after:content-[''] hover:underline"
          >
            {community.name}
          </Link>
          <p className="mt-0.5 text-meta text-text-sub">
            {plural(community.memberCount, "miembro", "miembros")} · {plural(community.plansThisWeek, "plan esta semana", "planes esta semana")} ·{" "}
            <span data-testid={`open-reports-${community.slug}`} className={community.openReports > 0 ? "text-accent-reason" : undefined}>
              {plural(community.openReports, "reporte abierto", "reportes abiertos")}
            </span>
          </p>
        </div>
        <StatusBadge suspended={suspended} />
      </div>

      {suspended ? (
        <form action={unsuspendCommunityAction} className="space-y-2">
          <input type="hidden" name="community_id" value={community.communityId} />
          <TextField label="motivo" name="reason" id={`unsuspend-community-reason-${community.communityId}`} required />
          <SubmitButton variant="secondary">levantar suspensión</SubmitButton>
        </form>
      ) : (
        <SuspendDisclosure label="suspender comunidad…">
          <form action={suspendCommunityAction} className="space-y-2">
            <input type="hidden" name="community_id" value={community.communityId} />
            <TextField label="motivo" name="reason" id={`suspend-community-reason-${community.communityId}`} required />
            <SubmitButton variant="secondary">suspender comunidad</SubmitButton>
          </form>
        </SuspendDisclosure>
      )}
    </Card>
  );
}

/**
 * Ticket p0g-12 (spec 3.22): the staff-only platform admin area. Every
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
    <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col">
      <BackBar href="/" />
      <main className="flex-1 space-y-6 px-[22px] pt-2 pb-10">
        <header className="space-y-1.5">
          <h1 className="text-title-2 lowercase">panel de administración</h1>
          <p className="text-body text-text-sub">
            {plural(communities.length, "comunidad", "comunidades")} · {plural(reports.length, "reporte abierto", "reportes abiertos")}
          </p>
        </header>

        <FormNotice message={adminOkText(ok)} />
        <FormError message={adminErrorText(error)} />

        <section className="space-y-3">
          <h2 className="text-headline lowercase">comunidades</h2>
          {communities.length === 0 ? (
            <EmptyState title="todavía no hay comunidades" description="cuando alguien cree una, la ves acá para suspenderla si hace falta." />
          ) : (
            <div className="space-y-3">
              {communities.map((community) => (
                <CommunityRow key={community.communityId} community={community} />
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-headline lowercase">reportes abiertos</h2>
          {reports.length === 0 ? (
            <EmptyState title="todo tranquilo" description="no hay reportes abiertos en toda la plataforma." />
          ) : (
            <div className="space-y-3">
              {reports.map((report) => {
                const href = adminReportHref(report);
                return (
                  <Card key={report.reportId} className="space-y-1" data-testid="admin-report-row">
                    <p className="text-[16px] font-semibold">
                      {href ? (
                        <Link
                          href={href}
                          className="relative text-highlight underline underline-offset-4 after:absolute after:inset-x-0 after:-inset-y-3 after:content-['']"
                        >
                          {report.targetLabel || "contenido reportado"}
                        </Link>
                      ) : (
                        report.targetLabel || "contenido reportado"
                      )}
                    </p>
                    <p className="text-meta text-text-sub">
                      {report.communityName ?? "sin comunidad"} · {report.reason} · {formatPanelDate(report.createdAt, DEFAULT_TIME_ZONE)}
                    </p>
                    {report.details ? <p className="text-sm text-text-primary">{report.details}</p> : null}
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-headline lowercase">buscar personas</h2>
          <form action="/admin" method="get" className="flex gap-2">
            <div className="min-w-0 flex-1">
              <TextField label="nombre" name="q" id="admin-user-search" defaultValue={query} placeholder="nombre y apellido" />
            </div>
            <SubmitButton className="self-end">buscar</SubmitButton>
          </form>

          {query && userResults.length === 0 ? (
            <EmptyState title="no encontramos a nadie" description="probá con otro nombre o con el apellido." />
          ) : null}

          <div className="space-y-3">
            {userResults.map((person) => {
              const suspended = person.platformSuspendedAt !== null;
              return (
                <Card key={person.userId} className="space-y-3" data-testid="admin-user-row">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[16px] font-semibold">{person.displayName || "sin nombre"}</p>
                    <StatusBadge suspended={suspended} />
                  </div>

                  {suspended ? (
                    <form action={unsuspendUserAction} className="space-y-2">
                      <input type="hidden" name="user_id" value={person.userId} />
                      <input type="hidden" name="q" value={query} />
                      <TextField label="motivo" name="reason" id={`unsuspend-user-reason-${person.userId}`} required />
                      <SubmitButton variant="secondary">levantar suspensión</SubmitButton>
                    </form>
                  ) : (
                    <SuspendDisclosure label="suspender persona…">
                      <form action={suspendUserAction} className="space-y-2">
                        <input type="hidden" name="user_id" value={person.userId} />
                        <input type="hidden" name="q" value={query} />
                        <TextField label="motivo" name="reason" id={`suspend-user-reason-${person.userId}`} required />
                        <SubmitButton variant="secondary">suspender persona</SubmitButton>
                      </form>
                    </SuspendDisclosure>
                  )}
                </Card>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
