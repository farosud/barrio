import Link from "next/link";
import { Card } from "@/components/ui/card";
import { formatClock, formatDay } from "@/lib/time/zone";
import type { DigestContent } from "@/lib/digest/content";

type DigestPreviewProps = {
  content: DigestContent | null;
  enabled: boolean;
};

/**
 * P0G-13's "digest preview" (spec 3.10): exactly what next Monday's weekly
 * digest would look like right now, computed live by
 * lib/digest/content.ts's buildDigestContent - never a stored draft, so
 * this always matches what the real job would build if it ran this
 * instant. Lives on /profile/notifications, next to the "en la app"/"push"
 * switches for the `weekly_digest` type (rendered generically by that
 * page's own preference loop - this component only shows the preview).
 */
export function DigestPreview({ content, enabled }: DigestPreviewProps) {
  return (
    <Card className="space-y-4" data-testid="digest-preview">
      <div className="space-y-1">
        <p className="text-sm text-text-primary">así se vería tu resumen semanal, el próximo lunes a las 9</p>
        <p className="text-xs text-text-muted">
          {enabled
            ? "lo recibís en avisos y, si tenés el push activado, también como push."
            : "ahora mismo lo tenés apagado - esto es solo una vista previa."}
        </p>
      </div>

      {!content ? (
        <p className="text-sm text-text-muted">necesitás estar en una comunidad para recibir el resumen.</p>
      ) : content.sections.length === 0 && !content.idea ? (
        <p className="text-sm text-text-muted">todavía no hay planes para la semana que viene.</p>
      ) : (
        <div className="space-y-4">
          {content.sections.map((section) => (
            <div key={section.communityId} className="space-y-2">
              {content.sections.length > 1 ? (
                <p className="text-xs tracking-wider text-highlight uppercase">{section.communityName}</p>
              ) : null}
              <ul className="space-y-2">
                {section.picks.map((pick) => (
                  <li key={pick.eventId} className="space-y-0.5">
                    <p className="text-sm font-medium text-text-primary">{pick.title}</p>
                    <p className="text-xs text-text-muted">
                      {formatDay(pick.startAt, content.timeZone, { weekday: "short", day: "numeric", month: "short" })} ·{" "}
                      {formatClock(pick.startAt, content.timeZone)}
                    </p>
                    <p className="text-xs text-highlight">{pick.reason}</p>
                  </li>
                ))}
              </ul>
              {section.moreCount > 0 ? (
                <p className="text-xs text-text-muted">
                  y {section.moreCount} plan{section.moreCount === 1 ? "" : "es"} más esta semana en {section.communityName}.
                </p>
              ) : null}
            </div>
          ))}

          {content.idea ? (
            <div className="space-y-1">
              <p className="text-xs tracking-wider text-highlight uppercase">una idea que le vendría bien a alguien que la organice</p>
              <p className="text-sm font-medium text-text-primary">{content.idea.title}</p>
              <p className="text-xs text-text-muted">{content.idea.reason}</p>
            </div>
          ) : null}

          <Link href={content.weekHref} className="block text-sm text-highlight underline">
            ver la semana →
          </Link>
        </div>
      )}
    </Card>
  );
}
