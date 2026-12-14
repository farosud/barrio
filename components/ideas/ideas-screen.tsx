"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ApiSuggestionCard, SuggestionPage } from "@/lib/suggestions/api";
import { CreateMenu } from "./create-menu";
import { DividerCard, EmptyDeckCard, ErrorCard, SkeletonCard } from "./deck-states";
import { IdeaCard, type IdeaCardActions } from "./idea-card";

/** Cards mounted around the active one (active -2 ... +2). */
const MOUNT_RADIUS = 2;
/** Start fetching the next page when the active card is this close to the end. */
const PREFETCH_AHEAD = 3;
const PAGE_SIZE = 10;

export type IdeasScreenProps = {
  communitySlug: string;
  communityName: string;
  initialPage: SuggestionPage | null;
  /** Extra per-card actions (iría, dismiss) layered on by the parent. */
  cardActions?: (card: Extract<ApiSuggestionCard, { kind: "plan" }>) => IdeaCardActions;
  onActiveCard?: (card: ApiSuggestionCard) => void;
  /** Lets the parent remove a card (dismiss) or patch it (iría) in place. */
  cardsRef?: React.MutableRefObject<{ remove: (id: string) => void; restore: (card: ApiSuggestionCard, index: number) => void; patch: (id: string, fn: (c: ApiSuggestionCard) => ApiSuggestionCard) => void } | null>;
};

type Status = "idle" | "loading" | "error";

/**
 * Proponer "ideas para vos" (spec sections 1, 5, 6, 7): a vertical, full-height
 * snap deck inside its own scroll container (100dvh minus the tab bar), never
 * the body. Every slot has the same height, so off-window cards are empty
 * shells and nothing jumps when content mounts.
 */
export function IdeasScreen({ communitySlug, communityName, initialPage, cardActions, onActiveCard, cardsRef }: IdeasScreenProps) {
  const [cards, setCards] = useState<ApiSuggestionCard[]>(() => dedupe(initialPage?.cards ?? []));
  const [cursor, setCursor] = useState<number>(initialPage?.nextCursor ?? 0);
  const [empty, setEmpty] = useState<boolean>(initialPage?.empty ?? false);
  const [status, setStatus] = useState<Status>("idle");
  const [loadedOnce, setLoadedOnce] = useState<boolean>(initialPage !== null);
  const [active, setActive] = useState(0);
  const [online, setOnline] = useState(true);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const inflight = useRef(false);

  const formHref = `/c/${communitySlug}/propose/form`;
  const remixHref = (id: string) => `/c/${communitySlug}/propose/form?remix=${id}`;

  const load = useCallback(async () => {
    if (inflight.current || empty) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    inflight.current = true;
    setStatus("loading");
    try {
      const exclude = cards.filter((c) => c.kind === "plan").slice(-30).map((c) => c.id).join(",");
      const params = new URLSearchParams({ cursor: String(cursor), limit: String(PAGE_SIZE) });
      if (exclude) params.set("exclude", exclude);
      const res = await fetch(`/api/c/${communitySlug}/suggestions?${params}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const page = (await res.json()) as SuggestionPage;
      setCards((prev) => dedupe([...prev, ...page.cards]));
      setCursor(page.nextCursor);
      setEmpty(page.empty);
      setStatus("idle");
    } catch {
      setStatus("error");
    } finally {
      inflight.current = false;
      setLoadedOnce(true);
    }
  }, [cards, cursor, empty, communitySlug]);

  // The observer and timers call the latest load() and read the latest count through refs.
  const loadRef = useRef(load);
  const countRef = useRef(cards.length);
  const statusRef = useRef<Status>(status);
  useEffect(() => {
    loadRef.current = load;
    countRef.current = cards.length;
    statusRef.current = status;
  }, [load, cards.length, status]);

  // First page when the server couldn't render one.
  useEffect(() => {
    if (initialPage) return;
    const timer = setTimeout(() => void loadRef.current(), 0);
    return () => clearTimeout(timer);
  }, [initialPage]);

  // Which card is on screen (the shell at least 60% visible inside the scroller),
  // and the prefetch: a few cards before the end, fetch the next page.
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.index);
          setActive(index);
          if (statusRef.current === "idle" && index >= countRef.current - PREFETCH_AHEAD) void loadRef.current();
        }
      },
      { root, threshold: 0.6 },
    );
    root.querySelectorAll<HTMLElement>("[data-index]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [cards.length, status]);

  useEffect(() => {
    const card = cards[active];
    if (card && onActiveCard) onActiveCard(card);
  }, [active, cards, onActiveCard]);

  useEffect(() => {
    const goOnline = () => {
      setOnline(true);
      // Back online after an error: let the next scroll (or this one) try again.
      setStatus((s) => (s === "error" ? "idle" : s));
    };
    const goOffline = () => setOnline(false);
    if (!navigator.onLine) queueMicrotask(goOffline);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  useEffect(() => {
    if (!cardsRef) return;
    cardsRef.current = {
      remove: (id) => setCards((prev) => prev.filter((c) => c.id !== id)),
      restore: (card, index) =>
        setCards((prev) => (prev.some((c) => c.id === card.id) ? prev : [...prev.slice(0, index), card, ...prev.slice(index)])),
      patch: (id, fn) => setCards((prev) => prev.map((c) => (c.id === id ? fn(c) : c))),
    };
  }, [cardsRef]);

  const goTo = useCallback((index: number) => {
    const el = scrollerRef.current?.querySelector<HTMLElement>(`[data-index="${index}"]`);
    el?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }, []);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select, dialog")) return;
    if (event.key === "ArrowDown" || event.key === "j") {
      event.preventDefault();
      goTo(Math.min(active + 1, cards.length - 1));
    } else if (event.key === "ArrowUp" || event.key === "k") {
      event.preventDefault();
      goTo(Math.max(active - 1, 0));
    }
  };

  const showSkeletonTail = !empty && (status === "loading" || !loadedOnce || (status === "idle" && cards.length === 0));
  const onlyEmpty = empty && cards.every((c) => c.kind === "divider");
  const visibleCards = useMemo(() => (onlyEmpty ? [] : cards), [cards, onlyEmpty]);

  return (
    <div className="relative h-[calc(100dvh-72px-env(safe-area-inset-bottom))] w-full overflow-hidden lg:h-[calc(100dvh-48px)]">
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 bg-[linear-gradient(to_bottom,rgba(13,13,15,0.55),transparent)] px-[22px] pt-[max(20px,env(safe-area-inset-top))] pb-8">
        <div className="min-w-0">
          <h1 className="text-title text-white">ideas para vos</h1>
          <p className="text-caption text-white/70">deslizá · remixá la que te cope</p>
        </div>
        <div className="pointer-events-auto">
          <CreateMenu formHref={formHref} linkHref={`${formHref}?link=1`} />
        </div>
      </header>
      {!online ? (
        <p role="status" className="absolute inset-x-0 top-[calc(max(20px,env(safe-area-inset-top))+64px)] z-10 mx-auto w-fit rounded-full bg-bg-raised/90 px-3 py-1.5 text-caption text-text-secondary">
          sin conexión · estás viendo las que ya cargaste
        </p>
      ) : null}
      <div
        ref={scrollerRef}
        role="feed"
        aria-busy={status === "loading"}
        aria-label="ideas para vos"
        tabIndex={0}
        onKeyDown={onKeyDown}
        data-testid="ideas-scroller"
        className="h-full touch-pan-y snap-y snap-mandatory overflow-x-hidden overflow-y-auto overscroll-contain focus-visible:outline-none"
      >
        {visibleCards.map((card, index) => (
          <div key={card.id} data-index={index} className="h-full w-full snap-start snap-always">
            {Math.abs(index - active) > MOUNT_RADIUS ? null : card.kind === "plan" ? (
              <IdeaCard
                card={card}
                communityName={communityName}
                remixHref={remixHref(card.id)}
                actions={cardActions ? { ...cardActions(card), iriaDisabled: !online } : {}}
              />
            ) : (
              <DividerCard card={card} communitySlug={communitySlug} communityName={communityName} formHref={formHref} />
            )}
          </div>
        ))}
        {onlyEmpty ? (
          <div data-index={0} className="h-full w-full snap-start snap-always">
            <EmptyDeckCard formHref={formHref} linkHref={`${formHref}?link=1`} />
          </div>
        ) : null}
        {showSkeletonTail ? (
          <div data-index={visibleCards.length} className="h-full w-full snap-start snap-always">
            <SkeletonCard />
          </div>
        ) : null}
        {status === "error" && online ? (
          <div data-index={visibleCards.length} className="h-full w-full snap-start snap-always">
            <ErrorCard onRetry={() => void load()} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function dedupe(cards: ApiSuggestionCard[]): ApiSuggestionCard[] {
  const seen = new Set<string>();
  return cards.filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
}
