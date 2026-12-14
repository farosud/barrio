import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ListRow } from "@/components/ui/list-row";
import { roleLabel } from "@/lib/communities/role-labels";
import type { MemberCommunity } from "@/lib/communities/service";
import { canApprove } from "@/lib/policy";
import { canOpenPanel } from "@/lib/policy/panel";

/** vos > tus comunidades: each community the member belongs to, their role in it, and the invite link tool (everyone can invite). */
export function YourCommunities({ communities }: { communities: MemberCommunity[] }) {
  return (
    <>
      {communities.map((community) => (
        <li key={community.id}>
          <ListRow
            href={`/c/${community.slug}`}
            leading={<Avatar name={community.name} seed={community.id} shape="tile" size={40} />}
            title={<span className="lowercase">{community.name}</span>}
            meta={roleLabel(community.role)}
          />
        </li>
      ))}
      {communities.map((community) => (
        <li key={`invite-${community.id}`}>
          <ListRow href={`/c/${community.slug}/invites`} title={communities.length > 1 ? `invitar gente a ${community.name.toLowerCase()}` : "invitar gente"} />
        </li>
      ))}
    </>
  );
}

type Row = { href: string; label: string; count?: number };

function organizerRows(community: MemberCommunity, pending: number, withName: boolean): Row[] {
  const base = `/c/${community.slug}`;
  const suffix = withName ? ` · ${community.name.toLowerCase()}` : "";
  const rows: Row[] = [];
  if (canOpenPanel(community.role)) rows.push({ href: `${base}/panel`, label: `panel${suffix}` });
  if (canApprove(community.role)) {
    rows.push({ href: `${base}/queue`, label: `para aprobar${suffix}`, count: pending });
    rows.push({ href: `${base}/solicitudes`, label: `solicitudes para entrar${suffix}` });
  }
  if (community.role === "admin") rows.push({ href: `${base}/tandas`, label: `tandas${suffix}` });
  return rows;
}

/** vos > organizar: the panel and approvals, only for the communities where the member's role allows them. */
export function organizerRowsFor(communities: MemberCommunity[], pendingByCommunity: Map<string, number>): Row[] {
  const withName = communities.filter((c) => canOpenPanel(c.role) || canApprove(c.role)).length > 1;
  return communities.flatMap((community) => organizerRows(community, pendingByCommunity.get(community.id) ?? 0, withName));
}

export function OrganizerLinks({ rows }: { rows: Row[] }) {
  return (
    <>
      {rows.map((row) => (
        <li key={row.href}>
          <ListRow href={row.href} title={row.label} trailing={row.count ? <Badge tone="accent">{row.count}</Badge> : undefined} />
        </li>
      ))}
    </>
  );
}
