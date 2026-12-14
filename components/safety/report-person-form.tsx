// Ticket 016: report a person (mockup 17) from the attendee list or a
// member's profile - the event page's host line keeps its own existing
// form (lib/events/reports.ts's reportUserAction, ticket 010), this one is
// for every other surface. Same unified categories either way
// (lib/safety/report-reasons.ts).
import { reportPersonAction } from "@/lib/safety/reports";
import { REPORT_REASONS } from "@/lib/safety/report-reasons";
import { SubmitButton } from "@/components/ui/submit-button";

type ReportPersonFormProps = {
  targetUserId: string;
  communityId: string | null;
  redirectTo: string;
  allowAlsoBlock?: boolean;
};

export function ReportPersonForm({ targetUserId, communityId, redirectTo, allowAlsoBlock = true }: ReportPersonFormProps) {
  return (
    <details className="rounded-2xl border border-white/10 p-4">
      <summary className="cursor-pointer text-secondary text-text-secondary">reportar a esta persona</summary>
      <form action={reportPersonAction} className="mt-3 space-y-3">
        <input type="hidden" name="target_user_id" value={targetUserId} />
        {communityId ? <input type="hidden" name="community_id" value={communityId} /> : null}
        <input type="hidden" name="redirect_to" value={redirectTo} />
        <div className="flex flex-col gap-2">
          {REPORT_REASONS.map((r) => (
            <label key={r.value} className="flex items-center gap-2 text-secondary text-text-primary">
              <input type="radio" name="reason" value={r.value} required />
              {r.label}
            </label>
          ))}
        </div>
        <textarea
          name="details"
          placeholder="contanos más (opcional)"
          className="w-full rounded-xl border border-white/10 bg-bg-sheet px-4 py-3 text-text-primary placeholder:text-text-tertiary"
        />
        {allowAlsoBlock ? (
          <label className="flex items-center gap-2 text-secondary text-text-secondary">
            <input type="checkbox" name="also_block" />
            también bloquear a esta persona
          </label>
        ) : null}
        <SubmitButton variant="secondary" className="w-full">
          enviar reporte
        </SubmitButton>
      </form>
    </details>
  );
}
