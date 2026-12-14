import Link from "next/link";
import { SELECT_CLASS } from "@/components/ui/select";
import { PanelShell } from "@/components/panel/panel-shell";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { TextField } from "@/components/ui/text-field";
import { roleLabel } from "@/lib/communities/role-labels";
import { requirePanelAccess } from "@/lib/panel/access";
import {
  changeRoleAction,
  liftSuspensionAction,
  reinstateMemberAction,
  removeMemberAction,
  suspendMemberAction,
} from "@/lib/panel/actions";
import { formatPanelDate } from "@/lib/panel/format";
import { memberLabelWithId, nameOrNull } from "@/lib/profile/labels";
import { getPanelMembers, getRemovedMembers, type PanelMember } from "@/lib/panel/service";
import { assignableRoles, canLiftSuspension, canRemoveMember, suspensionOptions, type MemberRole } from "@/lib/policy";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads the member's session and the member list per request - never prerendered.
export const instant = false;

type MembersPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string; ok?: string; error?: string }>;
};


function MemberCard(props: {
  member: PanelMember;
  slug: string;
  q: string;
  actorId: string;
  actorRole: MemberRole;
  timeZone: string;
  now: Date;
}) {
  const { member, slug, q, actorId, actorRole, timeZone, now } = props;
  const suspended = member.suspendedUntil !== null && new Date(member.suspendedUntil) > now;
  const roles = assignableRoles(actorRole, actorId, member.role, member.userId);
  const days = suspensionOptions(actorRole, actorId, member.role, member.userId);
  const canLift = suspended && member.userId !== actorId && canLiftSuspension(actorRole, member.role);
  const canRemove = canRemoveMember(actorRole, member.userId, actorId);
  const hasActions = roles.length > 0 || days.length > 0 || canLift || canRemove;

  return (
    <li className="py-1" data-testid="member-card">
      <div className="flex min-h-[64px] items-center gap-3.5 py-2">
        <Avatar name={nameOrNull(member.displayName) ?? "?"} seed={member.userId} size={40} />
        <div className="min-w-0 flex-1">
          <Link href={`/c/${slug}/members/${member.userId}`} className="relative block text-[16px] leading-snug font-semibold break-words text-text-primary underline-offset-4 after:absolute after:inset-x-0 after:-inset-y-3.5 after:content-[''] hover:underline">
            {memberLabelWithId(member.displayName, member.userId)}
          </Link>
          <p className="text-meta text-text-sub">
            {roleLabel(member.role)} · desde {formatPanelDate(member.joinedAt, timeZone)}
          </p>
        </div>
        {suspended && member.suspendedUntil ? (
          <Badge tone="warning">suspendido hasta {formatPanelDate(member.suspendedUntil, timeZone)}</Badge>
        ) : null}
      </div>

      {hasActions ? (
        <details className="group space-y-3 pb-2">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-full text-[15px] font-semibold text-accent-reason focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none [&::-webkit-details-marker]:hidden">
            gestionar
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </summary>

          {roles.length > 0 ? (
            <form action={changeRoleAction} className="space-y-3 rounded-2xl border border-line bg-bg-card p-4">
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="q" value={q} />
              <input type="hidden" name="user_id" value={member.userId} />
              <label className="block space-y-1.5">
                <span className="text-sm text-text-muted">nuevo rol</span>
                <select name="role" className={SELECT_CLASS} defaultValue={roles[0]}>
                  {roles.map((role) => (
                    <option key={role} value={role}>
                      {roleLabel(role)}
                    </option>
                  ))}
                </select>
              </label>
              <TextField label="motivo del cambio" name="reason" id={`role-reason-${member.userId}`} required />
              <SubmitButton variant="secondary">
                cambiar rol
              </SubmitButton>
            </form>
          ) : null}

          {days.length > 0 && !suspended ? (
            <form action={suspendMemberAction} className="space-y-3 rounded-2xl border border-line bg-bg-card p-4">
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="q" value={q} />
              <input type="hidden" name="user_id" value={member.userId} />
              <label className="block space-y-1.5">
                <span className="text-sm text-text-muted">suspender por</span>
                <select name="days" className={SELECT_CLASS} defaultValue={days[0]}>
                  {days.map((d) => (
                    <option key={d} value={d}>
                      {d} días
                    </option>
                  ))}
                </select>
              </label>
              <TextField label="motivo de la suspensión" name="reason" id={`suspend-reason-${member.userId}`} required />
              <SubmitButton variant="secondary">
                suspender
              </SubmitButton>
            </form>
          ) : null}

          {canLift ? (
            <form action={liftSuspensionAction} className="space-y-3 rounded-2xl border border-line bg-bg-card p-4">
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="q" value={q} />
              <input type="hidden" name="user_id" value={member.userId} />
              <input type="hidden" name="reason" value="suspensión levantada" />
              <SubmitButton variant="secondary">
                levantar suspensión
              </SubmitButton>
            </form>
          ) : null}

          {canRemove ? (
            <form action={removeMemberAction} className="space-y-3 rounded-2xl border border-line bg-bg-card p-4">
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="q" value={q} />
              <input type="hidden" name="user_id" value={member.userId} />
              <TextField label="motivo de la remoción" name="reason" id={`remove-reason-${member.userId}`} required />
              <SubmitButton variant="secondary">
                remover de la comunidad
              </SubmitButton>
            </form>
          ) : null}
        </details>
      ) : null}
    </li>
  );
}

/**
 * Ticket 023: members panel - list, search by name, change role with a
 * reason (ticket 005's change_member_role), suspend (7 days for organizers,
 * 7 or 30 for admins) or remove (admins only). Every action is offered only
 * when lib/policy/panel.ts says the database will accept it; the database
 * re-checks all of it.
 */
export default async function PanelMembersPage({ params, searchParams }: MembersPageProps) {
  const { slug } = await params;
  const { q, ok, error } = await searchParams;
  const ctx = await requirePanelAccess(slug);
  const [members, removed] = await Promise.all([
    getPanelMembers(ctx.supabase, ctx.communityId, q),
    ctx.role === "admin" ? getRemovedMembers(ctx.supabase, ctx.communityId) : Promise.resolve([]),
  ]);
  const now = new Date();

  return (
    <PanelShell ctx={ctx} active="miembros" title="miembros" ok={ok} error={error}>
      <form method="get" className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextField label="buscar por nombre" name="q" defaultValue={q ?? ""} />
        </div>
        <SubmitButton variant="secondary" className="shrink-0">
          buscar
        </SubmitButton>
      </form>
      {members.length === 0 ? <EmptyState title="no encontramos a nadie" description="no hay miembros con ese nombre." /> : null}
      <ul className="divide-y divide-line">
        {members.map((member) => (
          <MemberCard key={member.userId} member={member} slug={slug} q={q ?? ""} actorId={ctx.userId} actorRole={ctx.role} timeZone={ctx.communityTimeZone} now={now} />
        ))}
      </ul>
      {removed.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-headline lowercase">removidos</h2>
          <p className="text-meta text-text-sub">no pueden volver a entrar hasta que los habilites de nuevo.</p>
          <ul className="divide-y divide-line">
          {removed.map((person) => (
            <li key={person.userId} className="space-y-2 py-3" data-testid="removed-card">
              <p className="text-[16px] font-semibold">{memberLabelWithId(person.displayName, person.userId)}</p>
              <p className="text-meta text-text-sub">
                {formatPanelDate(person.removedAt, ctx.communityTimeZone)} · {person.reason}
              </p>
              <form action={reinstateMemberAction} className="space-y-2">
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="q" value={q} />
                <input type="hidden" name="user_id" value={person.userId} />
                <input type="hidden" name="reason" value="vuelta habilitada" />
                <SubmitButton variant="secondary">
                  habilitar de nuevo
                </SubmitButton>
              </form>
            </li>
          ))}
          </ul>
        </section>
      ) : null}
    </PanelShell>
  );
}
