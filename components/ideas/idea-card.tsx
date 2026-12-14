"use client";

import type { ApiPlanCard } from "@/lib/suggestions/api";
import { factsLine } from "@/lib/suggestions/format";
import { ActionRail } from "./action-rail";
import { IdeaCover } from "./idea-cover";

export type IdeaCardActions = {
  onDismiss?: () => void;
  onToggleIria?: () => void;
  iriaDisabled?: boolean;
  onCreate?: () => void;
};

/**
 * One full-height idea, Instagram-style (Emi's feedback, 14 Dec): full-bleed
 * photo, caption bottom-left, and every action in a right-edge rail. Remix
 * (the white circle in the rail) is the only white element.
 */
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
  const titleId = "idea-" + card.id + "-title";
  const descId = "idea-" + card.id + "-desc";
  const isSuggestOnly = card.action === "suggest_to_organizers";
  const facts = factsLine({ capacity: card.capacity, ...card.when, type: card.type });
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
      <div className="absolute bottom-4 left-0 flex max-w-full flex-col gap-2 pr-[84px] pl-[18px]">
        <p id={descId} className="min-w-0 text-caption text-white/85">
          {card.venue ? (
            <>
              <span className="text-row text-white">{card.venue.name}</span>
              {card.venue.neighborhood ? <> · {card.venue.neighborhood}</> : null}
            </>
          ) : (
            <span className="text-white">{card.locationType === "online" ? "online" : card.remix.place}</span>
          )}
        </p>
        <h2 id={titleId} className="line-clamp-3 text-title-detail [overflow-wrap:anywhere] text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.5)] first-letter:uppercase">
          {card.title}
        </h2>
        <p className="line-clamp-2 text-caption font-medium text-accent-reason">{card.why}</p>
        <p className="text-label text-white">{facts}</p>
        {card.topics.length > 0 ? (
          <ul className="flex flex-wrap gap-2" aria-label="temas">
            {card.topics.slice(0, 3).map((topic) => (
              <li key={topic} className="flex h-7 items-center rounded-full bg-white/12 px-3 text-label text-white/90 backdrop-blur-sm">
                {topic}
              </li>
            ))}
          </ul>
        ) : null}
        {isSuggestOnly ? <p className="text-caption text-white/65">solo organizadores pueden armar este tipo de plan en {communityName}.</p> : null}
      </div>
      <ActionRail
        title={card.title}
        iria={
          actions.onToggleIria
            ? { on: card.interest.mine, count: card.interest.count, disabled: actions.iriaDisabled, suggestOnly: isSuggestOnly, onToggle: actions.onToggleIria }
            : undefined
        }
        remixHref={isSuggestOnly ? undefined : remixHref}
        onDismiss={actions.onDismiss}
        onCreate={actions.onCreate}
      />
    </article>
  );
}
