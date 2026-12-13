import { headers } from "next/headers";
import Link from "next/link";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { CopyButton } from "@/components/invites/copy-button";
import { BottomTabBar } from "@/components/ui/bottom-tab-bar";
import { Card } from "@/components/ui/card";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { roleLabel } from "@/lib/communities/role-labels";
import { getMemberCommunities } from "@/lib/communities/service";
import { requireCommunityMember } from "@/lib/events/require-community-member";
import { inviteStatus, inviteUrl, listInvites } from "@/lib/invites/service";
import {
  attachInviteAction,
  closeWaveAction,
  createWaveAction,
  createWaveInviteAction,
  openWaveAction,
  rescheduleWaveAction,
} from "@/lib/waves/actions";
import { listWaves } from "@/lib/waves/service";
import { knownWaveMessage, WAVE_SIZE_MAX, WAVE_STATUS_LABELS } from "@/lib/waves/validation";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads the member's session, role, waves and invites per request - never prerendered.
export const instant = false;

type WavesPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ done?: string; error?: string; msg?: string }>;
};

const DONE_MESSAGES: Record<string, string> = {
  created: "listo, creamos la tanda.",
  rescheduled: "listo, cambiamos la fecha.",
  opened: "listo, la tanda está abierta y avisamos a quienes estaban esperando.",
  closed: "listo, cerramos la tanda.",
  link: "listo, generamos un link para la tanda.",
  attached: "listo, el link quedó en la tanda.",
};

const inputClass =
  "h-12 w-full rounded-xl border border-white/10 bg-bg-sheet px-4 text-text-primary placeholder:text-text-muted/60";

function formatDate(iso: string | null): string {
  if (!iso) return "sin fecha";
  return new Date(iso).toLocaleString("es-AR", {
    timeZone: "America/Argentina/Mendoza",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Ticket 018: waves. Admins only: create a wave (name, cohort tag, size, open
 * date), give it links, open it in one action, close it. The links of a wave
 * that has not opened do not work; the people who followed one and asked to
 * wait are told when it opens. Nothing leaves the app.
 */
export default async function WavesPage({ params, searchParams }: WavesPageProps) {
  const { slug } = await params;
  const { done, error, msg } = await searchParams;
  const ctx = await requireCommunityMember(slug);
  const communities = await getMemberCommunities(ctx.supabase);

  if (ctx.role !== "admin") {
    return (
      <div className="flex flex-1 flex-col">
        <CommunitySwitcher communities={communities} currentSlug={slug} />
        <main className="flex-1 space-y-4 px-5 pt-2 pb-10">
          <h1 className="text-2xl font-semibold tracking-tight lowercase">tandas</h1>
          <Card>
            <p className="text-text-primary">las tandas son solo para admins. ahora sos {roleLabel(ctx.role)}.</p>
          </Card>
        </main>
        <BottomTabBar communitySlug={slug} />
      </div>
    );
  }

  const [waves, invites] = await Promise.all([listWaves(ctx.supabase, ctx.communityId), listInvites(ctx.supabase, ctx.communityId)]);
  const h = await headers();
  const origin = h.get("origin") ?? "http://127.0.0.1:3000";
  const now = new Date();
  const freeInvites = invites.filter((invite) => !invite.waveId && inviteStatus(invite, now) === "active");
  const shownMessage = knownWaveMessage(msg);

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} currentSlug={slug} />
      <main className="flex-1 space-y-4 px-5 pt-2 pb-10">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight lowercase">tandas</h1>
          <p className="text-text-muted">
            abrí {ctx.communityName} de a tandas: cada una con su etiqueta, su tamaño y sus links. los links de una tanda que no abrió no funcionan.
          </p>
        </header>

        {done && DONE_MESSAGES[done] ? <FormNotice message={DONE_MESSAGES[done]} /> : null}
        {shownMessage ? <FormError message={shownMessage} /> : null}
        {error ? <FormError message="no pudimos hacer eso. probá de nuevo." /> : null}

        <Card className="space-y-3">
          <h2 className="text-lg font-medium">nueva tanda</h2>
          <form action={createWaveAction} className="space-y-3">
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="community_id" value={ctx.communityId} />
            <label className="block space-y-1.5">
              <span className="text-sm text-text-muted">nombre de la tanda</span>
              <input name="name" required maxLength={60} placeholder="ej. tanda 1" className={inputClass} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm text-text-muted">etiqueta del grupo</span>
              <input name="cohort_tag" required maxLength={30} placeholder="ej. founders, devs, runners" className={inputClass} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm text-text-muted">tamaño (cuánta gente entra)</span>
              <input name="size" type="number" required min={1} max={WAVE_SIZE_MAX} defaultValue={200} className={inputClass} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm text-text-muted">fecha de apertura (opcional, hora de Argentina)</span>
              <input name="opens_at" type="datetime-local" className={inputClass} />
            </label>
            <SubmitButton variant="primary" className="w-full">
              crear tanda
            </SubmitButton>
          </form>
        </Card>

        {waves.length === 0 ? <p className="text-text-muted">todavía no hay tandas.</p> : null}

        {waves.map((wave) => {
          const links = invites.filter((invite) => invite.waveId === wave.id);
          return (
            <Card key={wave.id} className="space-y-3" data-testid={`wave-${wave.name}`}>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-medium">{wave.name}</h2>
                <p className="text-sm text-text-muted">{WAVE_STATUS_LABELS[wave.status]}</p>
              </div>
              <p className="text-sm text-text-muted">
                etiqueta {wave.cohortTag} · entraron {wave.joined} de {wave.size}
                {wave.status === "scheduled" ? ` · abre ${formatDate(wave.opensAt)}` : ""}
              </p>

              {links.length === 0 ? <p className="text-sm text-text-muted">todavía no tiene links.</p> : null}
              {links.map((invite) => (
                <div key={invite.id} className="space-y-2 rounded-xl bg-bg-sheet p-3">
                  <p className="font-mono text-sm text-text-primary">{invite.code}</p>
                  <CopyButton value={inviteUrl(origin, invite.code)} />
                </div>
              ))}

              {wave.status !== "closed" ? (
                <form action={createWaveInviteAction}>
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="wave_id" value={wave.id} />
                  <SubmitButton variant="secondary" className="w-full">
                    generar link para esta tanda
                  </SubmitButton>
                </form>
              ) : null}

              {wave.status !== "closed" && freeInvites.length > 0 ? (
                <form action={attachInviteAction} className="flex gap-2">
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="wave_id" value={wave.id} />
                  <select name="invite_id" aria-label={`sumar un link a ${wave.name}`} className={inputClass}>
                    {freeInvites.map((invite) => (
                      <option key={invite.id} value={invite.id}>
                        {invite.code}
                      </option>
                    ))}
                  </select>
                  <SubmitButton variant="secondary">
                    sumar
                  </SubmitButton>
                </form>
              ) : null}

              {wave.status === "scheduled" ? (
                <form action={rescheduleWaveAction} className="flex gap-2">
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="wave_id" value={wave.id} />
                  <input name="opens_at" type="datetime-local" aria-label={`nueva fecha de ${wave.name}`} className={inputClass} />
                  <SubmitButton variant="secondary">
                    cambiar fecha
                  </SubmitButton>
                </form>
              ) : null}

              <div className="flex gap-2">
                {wave.status === "scheduled" ? (
                  <form action={openWaveAction} className="flex-1">
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="wave_id" value={wave.id} />
                    <SubmitButton variant="primary" className="w-full">
                      abrir ahora
                    </SubmitButton>
                  </form>
                ) : null}
                {wave.status !== "closed" ? (
                  <form action={closeWaveAction} className="flex-1">
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="wave_id" value={wave.id} />
                    <SubmitButton variant="secondary" className="w-full">
                      cerrar tanda
                    </SubmitButton>
                  </form>
                ) : null}
              </div>
            </Card>
          );
        })}

        <Link href={`/c/${slug}/invites`} className="block text-center text-sm text-text-muted underline">
          ver todas las invitaciones
        </Link>
        <Link href={`/c/${slug}`} className="block text-center text-sm text-text-muted underline">
          volver a la semana
        </Link>
      </main>

      <BottomTabBar communitySlug={slug} />
    </div>
  );
}
