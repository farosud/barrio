import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { Card } from "@/components/ui/card";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { PendingSubmit } from "@/components/ui/pending-submit";
import { createClient } from "@/lib/supabase/server";
import { listHiddenItems } from "@/lib/feed/hides";
import { unhideFromFeedAction } from "@/lib/feed/hide-actions";
import { getLessTypes } from "@/lib/feed/less";
import { restoreTypeAction } from "@/lib/feed/less-actions";
import { EVENT_TYPE_LABELS } from "@/lib/events/labels";
import { BackBar } from "@/components/ui/page-header";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { getMemberCommunities } from "@/lib/communities/service";

// Reads the member's own hides per request - never prerendered.
export const instant = false;

type HiddenPageProps = { searchParams: Promise<{ restored?: string; error?: string }> };

/** P0 gap (spec 3.7): everything hidden from the feed, each one reversible. */
export default async function HiddenPage({ searchParams }: HiddenPageProps) {
  const { restored, error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");
  const communities = await getMemberCommunities(supabase, data.user.id);
  const [items, lessTypes] = await Promise.all([listHiddenItems(supabase, data.user.id), getLessTypes(supabase, data.user.id)]);

  return (
    <div className="flex flex-1 flex-col">
    <BackBar href={"/profile"} />
    <main className="flex-1 space-y-4 px-[22px] pt-2 pb-10">
      <header className="space-y-1">
        <h1 className="text-title-detail lowercase">lo que ocultaste del feed</h1>
        <p className="text-text-tertiary">planes y anfitriones que no querés ver en tu semana. podés volver a mostrarlos cuando quieras.</p>
      </header>
      {restored ? <FormNotice message="listo, vuelve a aparecer en tu feed." /> : null}
      {error ? <FormError message="no pudimos hacer ese cambio. probá de nuevo." /> : null}
      {items.length === 0 && lessTypes.size === 0 ? <EmptyState title="no ocultaste nada" description="lo que ocultes de tu semana aparece acá, por si querés volver a mostrarlo." /> : null}
      {[...lessTypes].map((type) => (
        <Card key={"less-" + type} className="flex items-center justify-between gap-3">
          <p className="text-secondary">menos planes de tipo {EVENT_TYPE_LABELS[type]}</p>
          <form action={restoreTypeAction}>
            <input type="hidden" name="event_type" value={type} />
            <PendingSubmit className="shrink-0 text-caption text-highlight underline">volver a lo normal</PendingSubmit>
          </form>
        </Card>
      ))}
      {items.map((item) => (
        <Card key={item.kind + item.targetId} className="flex items-center justify-between gap-3">
          <p className="text-secondary">{item.label}</p>
          <form action={unhideFromFeedAction}>
            <input type="hidden" name="kind" value={item.kind} />
            <input type="hidden" name="target_id" value={item.targetId} />
            <PendingSubmit className="shrink-0 text-caption text-highlight underline">mostrar de nuevo</PendingSubmit>
          </form>
        </Card>
      ))}
    </main>
    <MemberTabBar active="perfil" communitySlug={communities[0]?.slug ?? null} />
    </div>
  );
}
