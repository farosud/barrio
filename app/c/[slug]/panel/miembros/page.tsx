import Link from "next/link";
import { PanelShell } from "@/components/panel/panel-shell";
import { Card } from "@/components/ui/card";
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
import { getPanelMembers, getRemovedMembers, type PanelMember } from "@/lib/panel/service";
import { assignableRoles, canLiftSuspension, canRemoveMember, suspensionOptions, type MemberRole } from "@/lib/policy";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads the member's session and the member list per request - never prerendered.
export const instant = false;

type MembersPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string; ok?: string; error?: string }>;
};

const SELECT_CLASS =
  "h-12 w-full rounded-xl border border-white/10 bg-bg-sheet px-4 text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-warm";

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
    <Card className="space-y-2" data-testid="member-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href={`/c/${slug}/members/${member.userId}`} className="text-sm font-semibold text-highlight underline">
            {member.displayName ?? "sin nombre"}
          </Link>
          <p className="text-xs text-text-muted">
            {roleLabel(member.role)} · desde {formatPanelDate(member.joinedAt, timeZone)}
          </p>
        </div>
        {suspended && member.suspendedUntil ? (
          <span className="rounded-full bg-warning-surface px-2 py-0.5 text-xs text-warning">
            suspendido hasta {formatPanelDate(member.suspendedUntil, timeZone)}
          </span>
        ) : null}
      </div>

      {hasActions ? (
        <details className="space-y-3">
          <summary className="cursor-pointer text-sm text-highlight">gestionar</summary>

          {roles.length > 0 ? (
            <form action={changeRoleAction} className="space-y-2">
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
            <form action={suspendMemberAction} className="space-y-2">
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
            <form action={liftSuspensionAction} className="space-y-2">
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
            <form action={removeMemberAction} className="space-y-2">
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
    </Card>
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
      <form method="get" className="space-y-2">
        <TextField label="buscar por nombre" name="q" defaultValue={q ?? ""} />
        <SubmitButton variant="secondary">
          buscar
        </SubmitButton>
      </form>
      {members.length === 0 ? <p className="text-text-muted">no encontramos a nadie con ese nombre.</p> : null}
      <div className="space-y-3">
        {members.map((member) => (
          <MemberCard key={member.userId} member={member} slug={slug} q={q ?? ""} actorId={ctx.userId} actorRole={ctx.role} timeZone={ctx.communityTimeZone} now={now} />
        ))}
      </div>
      {removed.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold lowercase">removidos</h2>
          <p className="text-xs text-text-muted">no pueden volver a entrar hasta que los habilites de nuevo.</p>
          {removed.map((person) => (
            <Card key={person.userId} className="space-y-2" data-testid="removed-card">
              <p className="text-sm font-semibold">{person.displayName ?? "sin nombre"}</p>
              <p className="text-xs text-text-muted">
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
            </Card>
          ))}
        </section>
      ) : null}
    </PanelShell>
  );
}
