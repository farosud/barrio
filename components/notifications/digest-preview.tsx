import Link from "next/link";
import { Card } from "@/components/ui/card";
import { formatClock, formatDay } from "@/lib/time/zone";
import type { DigestContent } from "@/lib/digest/content";

type DigestPreviewProps = {
  content: DigestContent | null;
  enabled: boolean;
};

/**
 * P0G-13's "digest preview" (spec 3.10, mockup 15): exactly what next Monday's
 * weekly digest would look like right now, computed live by
 * lib/digest/content.ts's buildDigestContent - never a stored draft, so
 * this always matches what the real job would build if it ran this
 * instant. Lives at the top of /profile/notifications, above the switches
 * (the `weekly_digest` row is rendered by that page's own preference loop -
 * this component only shows the preview).
 */
export function DigestPreview({ content, enabled }: DigestPreviewProps) {
  return (
    <Card className="space-y-4 p-5" data-testid="digest-preview">
      <div className="space-y-1">
        <p className="text-meta text-text-muted">vista previa · así se vería tu resumen semanal, el próximo lunes a las 9</p>
        <p className="text-meta text-text-muted">
          {enabled
            ? "lo recibís en avisos y, si tenés el push activado, también como push."
            : "ahora mismo lo tenés apagado - esto es solo una vista previa."}
        </p>
      </div>

      {!content ? (
        <p className="text-body text-text-sub">necesitás estar en una comunidad para recibir el resumen.</p>
      ) : content.sections.length === 0 && !content.idea ? (
        <p className="text-body text-text-sub">todavía no hay planes para la semana que viene.</p>
      ) : (
        <div className="space-y-4">
          {content.sections.map((section) => (
            <div key={section.communityId} className="space-y-2">
              {content.sections.length > 1 ? <p className="text-[15px] font-semibold">{section.communityName}</p> : null}
              <ul className="space-y-3">
                {section.picks.map((pick) => (
                  <li key={pick.eventId} className="space-y-0.5">
                    <p className="text-[15px] font-semibold text-text-primary">{pick.title}</p>
                    <p className="text-meta text-text-sub">
                      {formatDay(pick.startAt, content.timeZone, { weekday: "short", day: "numeric", month: "short" })} ·{" "}
                      {formatClock(pick.startAt, content.timeZone)}
                    </p>
                    <p className="text-meta text-accent-reason">{pick.reason}</p>
                  </li>
                ))}
              </ul>
              {section.moreCount > 0 ? (
                <p className="text-meta text-text-muted">
                  y {section.moreCount} plan{section.moreCount === 1 ? "" : "es"} más esta semana en {section.communityName}.
                </p>
              ) : null}
            </div>
          ))}

          {content.idea ? (
            <div className="space-y-1 border-t border-line pt-3">
              <p className="text-meta text-text-muted">una idea que le vendría bien a alguien que la organice</p>
              <p className="text-[15px] font-semibold text-text-primary">{content.idea.title}</p>
              <p className="text-meta text-text-sub">{content.idea.reason}</p>
            </div>
          ) : null}

          <Link href={content.weekHref} className="inline-flex min-h-11 items-center text-[15px] font-semibold text-accent-reason underline-offset-4 hover:underline">
            ver la semana →
          </Link>
        </div>
      )}
    </Card>
  );
}
