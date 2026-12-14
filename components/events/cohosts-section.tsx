import { Card } from "@/components/ui/card";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { PendingSubmit } from "@/components/ui/pending-submit";
import { addCohostAction, removeCohostAction } from "@/lib/events/cohost-actions";
import { MAX_COHOSTS, type Cohost } from "@/lib/events/cohosts";

type CohostsSectionProps = {
  slug: string;
  eventId: string;
  viewerId: string;
  canManage: boolean;
  cohosts: Cohost[];
  query: string;
  candidates: Cohost[];
  outcome?: string;
};

const OUTCOME_NOTICES: Record<string, string> = {
  added: "listo, sumaste a un coanfitrión.",
  removed: "listo, sacaste a ese coanfitrión.",
};

/** P0 gap (spec 3.6): co-hosts manage the plan with the host. Everyone sees who they are; managers add or remove them, and a co-host can step down. */
export function CohostsSection({ slug, eventId, viewerId, canManage, cohosts, query, candidates, outcome }: CohostsSectionProps) {
  if (!canManage && cohosts.length === 0) return null;
  const full = cohosts.length >= MAX_COHOSTS;

  return (
    <Card id="coanfitriones" className="space-y-3">
      <p className="text-label">coanfitriones</p>
      {outcome && OUTCOME_NOTICES[outcome] ? <FormNotice message={OUTCOME_NOTICES[outcome]} /> : null}
      {outcome === "error" ? <FormError message="no pudimos hacer ese cambio. probá de nuevo." /> : null}
      {cohosts.length === 0 ? <p className="text-secondary text-text-secondary">todavía no hay coanfitriones.</p> : null}
      <ul className="space-y-2">
        {cohosts.map((cohost) => (
          <li key={cohost.userId} className="flex items-center justify-between gap-2 text-secondary">
            <span>{cohost.label}</span>
            {canManage || cohost.userId === viewerId ? (
              <form action={removeCohostAction}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="event_id" value={eventId} />
                <input type="hidden" name="user_id" value={cohost.userId} />
                <PendingSubmit className="text-caption text-text-tertiary underline">
                  {cohost.userId === viewerId ? "dejar de ser coanfitrión" : "sacar"}
                </PendingSubmit>
              </form>
            ) : null}
          </li>
        ))}
      </ul>

      {canManage && !full ? (
        <div className="space-y-2">
          <form method="get" action={"#coanfitriones"} className="flex gap-2">
            <input
              name="cohost_q"
              defaultValue={query}
              aria-label="buscar a alguien de la comunidad"
              placeholder="buscá por nombre"
              className="min-w-0 flex-1 rounded-xl border border-white/10 bg-bg-sheet px-4 py-3 text-text-primary placeholder:text-text-tertiary"
            />
            <SubmitButton variant="secondary" className="shrink-0">
              buscar
            </SubmitButton>
          </form>
          {query.trim().length >= 2 && candidates.length === 0 ? (
            <p className="text-secondary text-text-secondary">no encontramos a nadie con ese nombre.</p>
          ) : null}
          <ul className="space-y-2">
            {candidates.map((candidate) => (
              <li key={candidate.userId} className="flex items-center justify-between gap-2 text-secondary">
                <span>{candidate.label}</span>
                <form action={addCohostAction}>
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="event_id" value={eventId} />
                  <input type="hidden" name="user_id" value={candidate.userId} />
                  <PendingSubmit className="text-caption text-highlight underline">sumar</PendingSubmit>
                </form>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {canManage && full ? <p className="text-caption text-text-tertiary">llegaste al máximo de {MAX_COHOSTS} coanfitriones.</p> : null}
    </Card>
  );
}
