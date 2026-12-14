import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { MemberCommunity } from "@/lib/communities/service";
import { canApprove } from "@/lib/policy";
import { canOpenPanel } from "@/lib/policy/panel";

type Row = { href: string; label: string; count?: number };

function rowsFor(community: MemberCommunity, pending: number): Row[] {
  const base = `/c/${community.slug}`;
  const rows: Row[] = [];
  if (canOpenPanel(community.role)) rows.push({ href: `${base}/panel`, label: `panel de ${community.name.toLowerCase()}` });
  if (canApprove(community.role)) {
    rows.push({ href: `${base}/queue`, label: "para aprobar", count: pending });
    rows.push({ href: `${base}/solicitudes`, label: "solicitudes para entrar" });
  }
  if (community.role === "admin") rows.push({ href: `${base}/tandas`, label: "tandas" });
  rows.push({ href: `${base}/invites`, label: "invitar gente" });
  return rows;
}

/**
 * vos > tu comunidad (design-02): the community tools that used to sit as a
 * column of links next to the feed title. Organizers and admins see the
 * panel and approvals (with how many plans are waiting); everyone can invite.
 */
export function CommunityLinks({ communities, pendingByCommunity }: { communities: MemberCommunity[]; pendingByCommunity: Map<string, number> }) {
  if (communities.length === 0) return null;
  return (
    <>
      {communities.map((community) => (
        <Card key={community.id} className="space-y-1 py-2">
          <p className="pt-2 text-headline lowercase">{community.name}</p>
          <ul className="divide-y divide-line">
            {rowsFor(community, pendingByCommunity.get(community.id) ?? 0).map((row) => (
              <li key={row.href}>
                <Link
                  href={row.href}
                  className="flex min-h-12 items-center justify-between gap-3 py-2 text-body focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
                >
                  <span>{row.label}</span>
                  <span className="flex items-center gap-2">
                    {row.count ? <Badge tone="accent">{row.count}</Badge> : null}
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 text-text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m9 6 6 6-6 6" />
                    </svg>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </>
  );
}
