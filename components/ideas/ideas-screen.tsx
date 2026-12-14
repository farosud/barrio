"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ApiSuggestionCard, SuggestionPage } from "@/lib/suggestions/api";
import { CreateSheet } from "./create-menu";
import { ActionRail } from "./action-rail";
import { DividerCard, EmptyDeckCard, ErrorCard, SkeletonCard } from "./deck-states";
import { postEvents, type ClientEvent } from "@/lib/suggestions/events";
import { IdeaCard } from "./idea-card";

/** Cards mounted around the active one (active -2 ... +2). */
const MOUNT_RADIUS = 2;
/** Start fetching the next page when the active card is this close to the end. */
const PREFETCH_AHEAD = 3;
const PAGE_SIZE = 10;
/** A card counts as seen after this long as the active card. */
const SEEN_AFTER_MS = 600;
/** Seen events go out in small batches. */
const SEEN_FLUSH_MS = 2_000;
/** How long "deshacer" stays up after a dismiss; the dismiss is only sent after it. */
const UNDO_MS = 5_000;

type PlanCardData = Extract<ApiSuggestionCard, { kind: "plan" }>;
type PendingDismiss = { card: ApiSuggestionCard; index: number; timer: number };

export type IdeasScreenProps = {
  communitySlug: string;
  communityName: string;
  initialPage: SuggestionPage | null;
};

type Status = "idle" | "loading" | "error";

/**
 * Proponer "ideas para vos" (spec sections 1, 5, 6, 7): a vertical, full-height
 * snap deck inside its own scroll container (100dvh minus the tab bar), never
 * the body. Every slot has the same height, so off-window cards are empty
 * shells and nothing jumps when content mounts.
 */
export function IdeasScreen({ communitySlug, communityName, initialPage }: IdeasScreenProps) {
  const [cards, setCards] = useState<ApiSuggestionCard[]>(() => dedupe(initialPage?.cards ?? []));
  const [cursor, setCursor] = useState<number>(initialPage?.nextCursor ?? 0);
  const [empty, setEmpty] = useState<boolean>(initialPage?.empty ?? false);
  const [status, setStatus] = useState<Status>("idle");
  const [loadedOnce, setLoadedOnce] = useState<boolean>(initialPage !== null);
  const [active, setActive] = useState(0);
  const [online, setOnline] = useState(true);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const inflight = useRef(false);
  const [toast, setToast] = useState<{ text: string; undo: boolean } | null>(null);
  const pendingDismiss = useRef<PendingDismiss | null>(null);
  const seenQueue = useRef<ClientEvent[]>([]);
  const seenSent = useRef(new Set<string>());
  const seenTimer = useRef<number | undefined>(undefined);
  const createDialog = useRef<HTMLDialogElement>(null);
  const openCreate = useCallback(() => createDialog.current?.showModal(), []);
  const flushTimer = useRef<number | undefined>(undefined);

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

  // Seen: a plan card that stays active for SEEN_AFTER_MS, logged once per visit.
  const activeId = cards[active]?.kind === "plan" ? cards[active].id : null;
  useEffect(() => {
    window.clearTimeout(seenTimer.current);
    if (!activeId || seenSent.current.has(activeId)) return;
    seenTimer.current = window.setTimeout(() => {
      seenSent.current.add(activeId);
      seenQueue.current.push({ id: activeId, kind: "seen" });
      if (flushTimer.current === undefined) {
        flushTimer.current = window.setTimeout(() => {
          flushTimer.current = undefined;
          const batch = seenQueue.current.splice(0);
          void postEvents(communitySlug, batch);
        }, SEEN_FLUSH_MS);
      }
    }, SEEN_AFTER_MS);
    return () => window.clearTimeout(seenTimer.current);
  }, [activeId, communitySlug]);

  // Leaving the page: send what's queued (and a pending dismiss) with a beacon.
  useEffect(() => {
    const flush = () => {
      const batch = seenQueue.current.splice(0);
      const pending = pendingDismiss.current;
      if (pending) {
        window.clearTimeout(pending.timer);
        pendingDismiss.current = null;
        batch.push({ id: pending.card.id, kind: "dismiss" });
      }
      if (batch.length) void postEvents(communitySlug, batch, true);
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [communitySlug]);

  const showToast = useCallback((text: string, undo = false) => setToast({ text, undo }), []);
  useEffect(() => {
    if (!toast || toast.undo) return;
    const timer = window.setTimeout(() => setToast(null), 3_000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const commitDismiss = useCallback(() => {
    const pending = pendingDismiss.current;
    if (!pending) return;
    window.clearTimeout(pending.timer);
    pendingDismiss.current = null;
    void postEvents(communitySlug, [{ id: pending.card.id, kind: "dismiss" }]);
  }, [communitySlug]);

  const dismiss = useCallback(
    (card: PlanCardData) => {
      commitDismiss();
      const index = cards.findIndex((c) => c.id === card.id);
      if (index < 0) return;
      setCards((prev) => prev.filter((c) => c.id !== card.id));
      const timer = window.setTimeout(() => {
        commitDismiss();
        setToast((t) => (t?.undo ? null : t));
      }, UNDO_MS);
      pendingDismiss.current = { card, index, timer };
      showToast("listo, no te la mostramos más", true);
    },
    [cards, commitDismiss, showToast],
  );

  const undoDismiss = useCallback(() => {
    const pending = pendingDismiss.current;
    if (!pending) return;
    window.clearTimeout(pending.timer);
    pendingDismiss.current = null;
    setCards((prev) => (prev.some((c) => c.id === pending.card.id) ? prev : [...prev.slice(0, pending.index), pending.card, ...prev.slice(pending.index)]));
    setToast(null);
  }, []);

  const toggleIria = useCallback(
    async (card: PlanCardData) => {
      const on = !card.interest.mine;
      const patch = (mine: boolean, delta: number) =>
        setCards((prev) =>
          prev.map((c) => (c.id === card.id && c.kind === "plan" ? { ...c, interest: { mine, count: Math.max(0, c.interest.count + delta) } } : c)),
        );
      patch(on, on ? 1 : -1);
      const ok = await postEvents(communitySlug, [{ id: card.id, kind: on ? "iria_on" : "iria_off" }]);
      if (!ok) {
        patch(!on, on ? -1 : 1);
        showToast(on ? "no pudimos guardar tu iría, probá de nuevo" : "no pudimos sacar tu iría, probá de nuevo");
      } else if (on) {
        showToast(card.action === "suggest_to_organizers" ? "listo, les llega a los organizadores" : "listo, te avisamos si alguien la arma");
      }
    },
    [communitySlug, showToast],
  );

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
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 px-[18px] pt-[max(14px,env(safe-area-inset-top))]">
        <h1 className="text-heading text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.5)]">ideas para vos</h1>
      </header>
      <CreateSheet dialogRef={createDialog} formHref={formHref} linkHref={formHref + "?link=1"} />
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
                actions={{ onDismiss: () => dismiss(card), onToggleIria: () => void toggleIria(card), iriaDisabled: !online, onCreate: openCreate }}
              />
            ) : (
              <div className="relative h-full w-full">
                <DividerCard card={card} communitySlug={communitySlug} communityName={communityName} formHref={formHref} />
                <ActionRail title="crear" onCreate={openCreate} />
              </div>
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
      {toast ? (
        <div
          role="status"
          className="absolute inset-x-4 top-[calc(max(20px,env(safe-area-inset-top))+64px)] z-20 flex items-center justify-between gap-3 rounded-2xl bg-bg-raised/95 px-4 py-3 text-body text-text-primary shadow-lg"
        >
          <span>{toast.text}</span>
          {toast.undo ? (
            <button type="button" onClick={undoDismiss} className="shrink-0 rounded-full px-3 py-1.5 text-label text-accent-warm hover:bg-white/5">
              deshacer
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function dedupe(cards: ApiSuggestionCard[]): ApiSuggestionCard[] {
  const seen = new Set<string>();
  return cards.filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
}
