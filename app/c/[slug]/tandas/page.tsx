import { headers } from "next/headers";
import { FIELD_CLASS } from "@/components/ui/field-styles";
import { SELECT_CLASS } from "@/components/ui/select";
import Link from "next/link";
import { CopyButton } from "@/components/invites/copy-button";
import { BottomTabBar } from "@/components/ui/bottom-tab-bar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { roleLabel } from "@/lib/communities/role-labels";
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
import { BackBar } from "@/components/ui/page-header";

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

/** Text inputs get the plain field; only the real <select> wears the chevron. */
const inputClass = FIELD_CLASS;

function formatDate(iso: string | null): string {
  if (!iso) return "sin fecha";
  return new Date(iso).toLocaleString("es-AR", {
    timeZone: "America/Argentina/Mendoza",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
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

  if (ctx.role !== "admin") {
    return (
      <div className="flex flex-1 flex-col">
        <BackBar href={`/c/${slug}/panel`} />
        <main className="flex-1 space-y-4 px-[22px] pt-2 pb-10">
          <h1 className="text-title lowercase">tandas</h1>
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
      <BackBar href={`/c/${slug}/panel`} />
      <main className="flex-1 space-y-4 px-[22px] pt-2 pb-10">
        <header className="space-y-1">
          <h1 className="text-title lowercase">tandas</h1>
          <p className="text-body text-text-secondary">
            abrí {ctx.communityName} de a tandas: cada una con su etiqueta, su tamaño y sus links. los links de una tanda que no abrió no funcionan.
          </p>
        </header>

        {done && DONE_MESSAGES[done] ? <FormNotice message={DONE_MESSAGES[done]} /> : null}
        {shownMessage ? <FormError message={shownMessage} /> : null}
        {error ? <FormError message="no pudimos hacer eso. probá de nuevo." /> : null}

        {waves.length === 0 ? <EmptyState title="todavía no hay tandas" description="armá la primera abajo: nombre, etiqueta, tamaño y links." /> : null}

        {waves.map((wave) => {
          const links = invites.filter((invite) => invite.waveId === wave.id);
          return (
            <Card key={wave.id} className="space-y-3" data-testid={`wave-${wave.name}`}>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-heading">{wave.name}</h2>
                <Badge tone={wave.status === "open" ? "success" : wave.status === "scheduled" ? "warning" : "neutral"}>{WAVE_STATUS_LABELS[wave.status]}</Badge>
              </div>
              <ProgressBar value={wave.joined} max={wave.size} />
              <p className="text-caption text-text-tertiary">
                etiqueta {wave.cohortTag} · entraron {wave.joined} de {wave.size}
                {wave.status === "scheduled" ? ` · abre ${formatDate(wave.opensAt)}` : ""}
              </p>

              {links.length === 0 ? <p className="text-secondary text-text-secondary">todavía no tiene links.</p> : null}
              {links.map((invite) => (
                <div key={invite.id} className="space-y-2 rounded-xl bg-bg-sheet p-3">
                  <p className="font-mono text-secondary text-text-primary">{invite.code}</p>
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
                <form action={attachInviteAction} className="space-y-1.5">
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="wave_id" value={wave.id} />
                  <p className="text-caption text-text-tertiary">o sumá un link que ya tenías</p>
                  <div className="flex gap-2">
                  <select name="invite_id" aria-label={`sumar un link a ${wave.name}`} className={SELECT_CLASS + " min-w-0 flex-1"}>
                    {freeInvites.map((invite) => (
                      <option key={invite.id} value={invite.id}>
                        {invite.code}
                      </option>
                    ))}
                  </select>
                  <SubmitButton variant="secondary">
                    sumar
                  </SubmitButton>
                  </div>
                </form>
              ) : null}

              {wave.status === "scheduled" ? (
                <form action={rescheduleWaveAction} className="space-y-2">
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="wave_id" value={wave.id} />
                  <div className="flex gap-2">
                    <input name="opens_on" aria-label={`nuevo día de ${wave.name} (dd/mm)`} placeholder="dd/mm" inputMode="numeric" autoComplete="off" className={inputClass + " min-w-0 flex-1"} />
                    <input name="opens_time" aria-label={`nueva hora de ${wave.name} (hh:mm, 24 h)`} placeholder="hh:mm" inputMode="numeric" autoComplete="off" className={inputClass + " min-w-0 flex-1"} />
                  </div>
                  <SubmitButton variant="secondary" className="w-full">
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

        <Card className="space-y-3">
          <h2 className="text-heading">nueva tanda</h2>
          <form action={createWaveAction} className="space-y-3">
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="community_id" value={ctx.communityId} />
            <label className="block space-y-1.5">
              <span className="text-body text-text-secondary">nombre de la tanda</span>
              <input name="name" required maxLength={60} placeholder="ej. tanda 1" className={inputClass} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-body text-text-secondary">etiqueta del grupo</span>
              <input name="cohort_tag" required maxLength={30} placeholder="ej. founders, devs, runners" className={inputClass} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-body text-text-secondary">tamaño (cuánta gente entra)</span>
              <input name="size" type="number" required min={1} max={WAVE_SIZE_MAX} defaultValue={200} className={inputClass} />
            </label>
            <fieldset className="space-y-1.5">
              <legend className="text-body text-text-secondary">fecha de apertura (opcional, hora de Argentina)</legend>
              <div className="flex gap-2">
                <input name="opens_on" aria-label="día de apertura (dd/mm)" placeholder="dd/mm" inputMode="numeric" autoComplete="off" className={inputClass + " min-w-0 flex-1"} />
                <input name="opens_time" aria-label="hora de apertura (hh:mm, 24 h)" placeholder="hh:mm" inputMode="numeric" autoComplete="off" className={inputClass + " min-w-0 flex-1"} />
              </div>
            </fieldset>
            <SubmitButton variant="primary" className="w-full">
              crear tanda
            </SubmitButton>
          </form>
        </Card>

        <Link href={`/c/${slug}/invites`} className="flex min-h-11 items-center justify-center text-secondary text-text-secondary underline">
          ver todas las invitaciones
        </Link>
        <Link href={`/c/${slug}`} className="flex min-h-11 items-center justify-center text-secondary text-text-secondary underline">
          volver a la semana
        </Link>
      </main>

      <BottomTabBar communitySlug={slug} />
    </div>
  );
}
