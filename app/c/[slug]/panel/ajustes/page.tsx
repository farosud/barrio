import { PanelShell } from "@/components/panel/panel-shell";
import { Card } from "@/components/ui/card";
import { ListRow } from "@/components/ui/list-row";
import { RadioCard } from "@/components/ui/radio-card";
import { SwatchRadio } from "@/components/ui/swatch-radio";
import { TextField } from "@/components/ui/text-field";
import { TextareaField } from "@/components/ui/textarea";
import { PALETTE, PALETTE_KEYS, paletteGradientStyle } from "@/lib/communities/palette";
import { requirePanelAccess } from "@/lib/panel/access";
import {
  runTrustedHostPromotionAction,
  setCommunityPurposeAction,
  setInviteLimitsEnabledAction,
  setTrustedHostPromotionAction,
  updateSettingsAction,
} from "@/lib/panel/actions";
import { getCommunitySettings, type AccessMode } from "@/lib/panel/service";
import { canEditSettings, canExportCommunity } from "@/lib/policy";
import { TRUSTED_HOST_RULES } from "@/lib/promotion/rules";
import { detectFocus, FOCUS_THEME_LABELS, PURPOSE_MAX_LENGTH } from "@/lib/suggestions/community-focus";
import { getCommunityPurpose } from "@/lib/suggestions/community-purpose";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads the member's session and the community's settings per request - never prerendered.
export const instant = false;

type SettingsPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
};

const ACCESS_LABELS: Record<AccessMode, { title: string; detail: string }> = {
  public: { title: "pública", detail: "cualquiera puede entrar" },
  request: { title: "con solicitud", detail: "alguien del equipo aprueba" },
  invite_only: { title: "solo por invitación", detail: "entran con un link" },
};

/**
 * Ticket 023: community settings - name, color, who can enter and the rules
 * text (017). Admins only; organizers see the current values read-only.
 * Event-type permissions are deliberately not editable here (fixed matrix,
 * spec 3.5; AGENTS.md rules out editing them in P0).
 */
export default async function PanelSettingsPage({ params, searchParams }: SettingsPageProps) {
  const { slug } = await params;
  const { ok, error } = await searchParams;
  const ctx = await requirePanelAccess(slug);
  const settings = await getCommunitySettings(ctx.supabase, ctx.communityId);
  const editable = canEditSettings(ctx.role);
  const purpose = editable ? await getCommunityPurpose(ctx.supabase, ctx.communityId) : null;
  const focus = detectFocus(purpose);

  return (
    <PanelShell ctx={ctx} active="ajustes" title="ajustes" ok={ok} error={error}>
      {!settings ? (
        <p className="text-text-muted">no pudimos cargar los ajustes.</p>
      ) : !editable ? (
        <Card className="space-y-2">
          <p className="text-sm text-text-primary">solo los admins cambian los ajustes de la comunidad.</p>
          <p className="text-sm text-text-muted">nombre: {settings.name}</p>
          <p className="text-sm text-text-muted">entrada: {ACCESS_LABELS[settings.accessMode].title}</p>
        </Card>
      ) : (
        <form action={updateSettingsAction} className="space-y-4">
          <input type="hidden" name="slug" value={slug} />
          <TextField label="nombre de la comunidad" name="name" defaultValue={settings.name} required maxLength={60} />

          <fieldset className="space-y-2">
            <legend className="text-body text-text-sub">color</legend>
            <div className="flex flex-wrap gap-x-1 gap-y-3 pt-1">
              {PALETTE_KEYS.map((key) => (
                <SwatchRadio
                  key={key}
                  name="accent_key"
                  value={key}
                  label={PALETTE[key].label}
                  style={paletteGradientStyle(key)}
                  defaultChecked={(settings.accentKey ?? "sunset") === key}
                />
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-body text-text-sub">quién puede entrar</legend>
            {(Object.keys(ACCESS_LABELS) as AccessMode[]).map((mode) => (
              <RadioCard
                key={mode}
                name="access_mode"
                value={mode}
                title={ACCESS_LABELS[mode].title}
                description={ACCESS_LABELS[mode].detail}
                defaultChecked={settings.accessMode === mode}
              />
            ))}
          </fieldset>

          <TextareaField label="reglas de la comunidad" name="rules" rows={6} defaultValue={settings.rules ?? ""} maxLength={2000} />

          <SubmitButton variant="primary" className="w-full">
            guardar ajustes
          </SubmitButton>
        </form>
      )}

      {settings && editable ? (
        <section className="mt-8 space-y-3" data-testid="purpose-settings">
          <h2 className="text-headline lowercase">de qué va la comunidad</h2>
          <p className="text-sm text-text-muted">
            contá qué hace la comunidad y qué busca. las ideas de planes que ve la gente en proponer van a ser sobre eso.
          </p>
          <form action={setCommunityPurposeAction} className="space-y-2">
            <input type="hidden" name="slug" value={slug} />
            <TextareaField
              label="qué hacen y qué buscan"
              name="purpose"
              rows={4}
              defaultValue={purpose ?? ""}
              maxLength={PURPOSE_MAX_LENGTH}
              placeholder="por ejemplo: hacemos crecer los proyectos de ia y cripto que se arman en argentina y acompañamos a quienes emprenden."
            />
            <SubmitButton variant="secondary">
              guardar
            </SubmitButton>
          </form>
          {focus.length > 0 ? (
            <div className="space-y-2" data-testid="purpose-focus">
              <p className="text-sm text-text-muted">las ideas van a ser sobre:</p>
              <ul className="flex flex-wrap gap-2">
                {focus.map((theme) => (
                  <li key={theme} className="rounded-full border border-line px-3 py-1 text-sm text-text-primary">
                    {FOCUS_THEME_LABELS[theme]}
                  </li>
                ))}
              </ul>
            </div>
          ) : purpose ? (
            <p className="text-sm text-text-muted" data-testid="purpose-no-focus">
              no reconocimos un tema en ese texto, así que las ideas siguen siendo generales. probá nombrar los temas, por ejemplo: ia, cripto,
              emprender, correr, libros.
            </p>
          ) : null}
        </section>
      ) : null}

      {settings && editable ? (
        <section className="mt-8 space-y-3" data-testid="promotion-settings">
          <h2 className="text-headline lowercase">host de confianza</h2>
          <p className="text-sm text-text-muted">
            en automático, cada noche pasa a host de confianza quien tiene {TRUSTED_HOST_RULES.minHostedPlans}+ planes hechos, un promedio de{" "}
            {TRUSTED_HOST_RULES.minAverageHostRating.toFixed(1)}+ con {TRUSTED_HOST_RULES.minResponses}+ respuestas, {TRUSTED_HOST_RULES.minDaysInCommunity}+ días en la
            comunidad y ningún reporte confirmado. en manual solo lo decide el equipo.
          </p>
          <form action={setTrustedHostPromotionAction} className="space-y-2">
            <input type="hidden" name="slug" value={slug} />
            <RadioCard name="mode" value="auto" title="automática" defaultChecked={settings.trustedHostPromotion === "auto"} />
            <RadioCard name="mode" value="manual" title="manual" defaultChecked={settings.trustedHostPromotion === "manual"} />
            <SubmitButton variant="secondary">
              guardar
            </SubmitButton>
          </form>
          {settings.trustedHostPromotion === "auto" ? (
            <form action={runTrustedHostPromotionAction}>
              <input type="hidden" name="slug" value={slug} />
              <SubmitButton variant="secondary">
                revisar ahora
              </SubmitButton>
            </form>
          ) : null}
        </section>
      ) : null}

      {settings && editable ? (
        <section className="mt-8 space-y-3" data-testid="invite-limits-settings">
          <h2 className="text-headline lowercase">límite de invitaciones</h2>
          <p className="text-sm text-text-muted">
            con el límite activo, cada miembro puede sumar hasta 5 personas por mes con su link y cada host de
            confianza hasta 20; organizadores y admins no tienen límite. apagarlo saca el límite para
            toda la comunidad.
          </p>
          <form action={setInviteLimitsEnabledAction} className="space-y-2">
            <input type="hidden" name="slug" value={slug} />
            <RadioCard name="enabled" value="true" title="activo" defaultChecked={settings.inviteLimitsEnabled} />
            <RadioCard name="enabled" value="false" title="apagado" defaultChecked={!settings.inviteLimitsEnabled} />
            <SubmitButton variant="secondary">
              guardar
            </SubmitButton>
          </form>
        </section>
      ) : null}

      {canExportCommunity(ctx.role) ? (
        <section className="space-y-2 pt-4" data-testid="community-export">
          <h2 className="text-headline lowercase">exportar datos de la comunidad</h2>
          <p className="text-meta text-text-sub">
            descargá la comunidad en csv: quiénes son los miembros, quién fue a cada plan y qué feedback dejaron. el feedback se exporta anónimo, como
            en el resto de barrio.
          </p>
          <ul className="divide-y divide-line">
            <li>
              <ListRow external href={`/c/${slug}/panel/export/members`} title="descargar miembros (.csv)" />
            </li>
            <li>
              <ListRow external href={`/c/${slug}/panel/export/attendance`} title="descargar asistencia (.csv)" />
            </li>
            <li>
              <ListRow external href={`/c/${slug}/panel/export/feedback`} title="descargar feedback (.csv)" />
            </li>
          </ul>
        </section>
      ) : null}
    </PanelShell>
  );
}
