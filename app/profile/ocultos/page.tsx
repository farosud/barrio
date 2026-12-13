import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { PendingSubmit } from "@/components/ui/pending-submit";
import { createClient } from "@/lib/supabase/server";
import { listHiddenItems } from "@/lib/feed/hides";
import { unhideFromFeedAction } from "@/lib/feed/hide-actions";
import { getLessTypes } from "@/lib/feed/less";
import { restoreTypeAction } from "@/lib/feed/less-actions";
import { EVENT_TYPE_LABELS } from "@/lib/events/labels";

// Reads the member's own hides per request - never prerendered.
export const instant = false;

type HiddenPageProps = { searchParams: Promise<{ restored?: string; error?: string }> };

/** P0 gap (spec 3.7): everything hidden from the feed, each one reversible. */
export default async function HiddenPage({ searchParams }: HiddenPageProps) {
  const { restored, error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");
  const [items, lessTypes] = await Promise.all([listHiddenItems(supabase, data.user.id), getLessTypes(supabase, data.user.id)]);

  return (
    <main className="flex-1 space-y-4 px-5 pt-10 pb-10">
      <header className="space-y-1">
        <p className="font-mono text-xs tracking-widest text-text-muted uppercase">
          <Link href="/profile">tu perfil</Link> · ocultos
        </p>
        <h1 className="text-2xl font-semibold tracking-tight lowercase">lo que ocultaste del feed</h1>
        <p className="text-text-muted">planes y anfitriones que no querés ver en tu semana. podés volver a mostrarlos cuando quieras.</p>
      </header>
      {restored ? <FormNotice message="listo, vuelve a aparecer en tu feed." /> : null}
      {error ? <FormError message="no pudimos hacer ese cambio. probá de nuevo." /> : null}
      {items.length === 0 && lessTypes.size === 0 ? <p className="text-text-muted">no ocultaste nada.</p> : null}
      {[...lessTypes].map((type) => (
        <Card key={"less-" + type} className="flex items-center justify-between gap-3">
          <p className="text-sm">menos planes de tipo {EVENT_TYPE_LABELS[type]}</p>
          <form action={restoreTypeAction}>
            <input type="hidden" name="event_type" value={type} />
            <PendingSubmit className="shrink-0 text-xs text-highlight underline">volver a lo normal</PendingSubmit>
          </form>
        </Card>
      ))}
      {items.map((item) => (
        <Card key={item.kind + item.targetId} className="flex items-center justify-between gap-3">
          <p className="text-sm">{item.label}</p>
          <form action={unhideFromFeedAction}>
            <input type="hidden" name="kind" value={item.kind} />
            <input type="hidden" name="target_id" value={item.targetId} />
            <PendingSubmit className="shrink-0 text-xs text-highlight underline">mostrar de nuevo</PendingSubmit>
          </form>
        </Card>
      ))}
    </main>
  );
}
