"use client";

import Link from "next/link";
import { buttonClassName } from "@/components/ui/button";
import type { ApiPlanCard } from "@/lib/suggestions/api";
import { factsLine, interestLine } from "@/lib/suggestions/format";
import { IdeaCover } from "./idea-cover";

export type IdeaCardActions = {
  onDismiss?: () => void;
  onToggleIria?: () => void;
  iriaDisabled?: boolean;
};

/** One full-height idea (spec section 2, mock A). Remix is the only white element. */
export function IdeaCard({
  card,
  communityName,
  remixHref,
  actions = {},
}: {
  card: ApiPlanCard;
  communityName: string;
  remixHref: string;
  actions?: IdeaCardActions;
}) {
  const titleId = `idea-${card.id}-title`;
  const descId = `idea-${card.id}-desc`;
  const interest = interestLine(card.interest, communityName);
  const isSuggestOnly = card.action === "suggest_to_organizers";
  const iriaOn = card.interest.mine;
  return (
    <article
      aria-labelledby={titleId}
      aria-describedby={descId}
      aria-posinset={card.position + 1}
      aria-setsize={-1}
      data-testid="idea-card"
      data-suggestion-id={card.id}
      className="relative h-full w-full overflow-hidden"
    >
      <IdeaCover name={card.venue?.name ?? null} color={card.venue?.color ?? null} photo={card.venue?.photo ?? null} type={card.type} />
      <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_28%,var(--bg-base)_60%)]" />
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2.5 px-[22px] pb-4">
        <p id={descId} className="min-w-0 text-caption text-white/80">
          {card.venue ? (
            <>
              <span className="text-row text-white">{card.venue.name}</span>
              {card.venue.neighborhood ? <> · {card.venue.neighborhood}</> : null}
              <span className="sr-only"> · {factsLine({ capacity: card.capacity, ...card.when, type: card.type })}</span>
            </>
          ) : (
            <span className="text-white">{card.locationType === "online" ? "online" : card.remix.place}</span>
          )}
        </p>
        <h2 id={titleId} className="line-clamp-3 text-title-detail [overflow-wrap:anywhere] text-white first-letter:uppercase">
          {card.title}
        </h2>
        <p className="truncate text-caption font-medium text-accent-reason">{card.why}</p>
        <p aria-hidden="true" className="text-label text-white">
          {factsLine({ capacity: card.capacity, ...card.when, type: card.type })}
        </p>
        {card.topics.length > 0 ? (
          <ul className="flex flex-wrap gap-2" aria-label="temas">
            {card.topics.map((topic) => (
              <li key={topic} className="flex h-7 items-center rounded-full bg-white/8 px-3 text-label text-text-secondary">
                {topic}
              </li>
            ))}
          </ul>
        ) : null}
        {interest ? <p className="text-caption text-text-secondary">{interest}</p> : null}
        <div className="mt-1 flex items-center gap-2.5">
          {actions.onDismiss ? (
            <button
              type="button"
              aria-label={`no me interesa: ${card.title}`}
              onClick={actions.onDismiss}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/8 text-lg text-text-primary transition active:scale-95 focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none motion-reduce:transition-none"
            >
              ✕
            </button>
          ) : null}
          {actions.onToggleIria ? (
            <button
              type="button"
              aria-pressed={iriaOn}
              disabled={actions.iriaDisabled}
              onClick={actions.onToggleIria}
              className={buttonClassName("secondary", "md", `${isSuggestOnly ? "flex-1" : "shrink-0"} transition-colors duration-150 ${iriaOn ? "border-accent-warm text-accent-warm" : ""}`)}
            >
              {isSuggestOnly ? (iriaOn ? "✓ sugerida" : "sugerir a organizadores") : iriaOn ? "✓ irías" : "iría"}
            </button>
          ) : null}
          {isSuggestOnly ? null : (
            <Link href={remixHref} aria-label={`remixar: ${card.title}`} className={buttonClassName("primary", "md", "h-[52px] min-w-0 flex-1")}>
              remixar
            </Link>
          )}
        </div>
        {isSuggestOnly ? <p className="text-caption text-text-tertiary">solo organizadores pueden armar este tipo de plan en {communityName}.</p> : null}
      </div>
    </article>
  );
}
