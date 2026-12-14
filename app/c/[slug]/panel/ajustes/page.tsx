import { PanelShell } from "@/components/panel/panel-shell";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/text-field";
import { TextareaField } from "@/components/ui/textarea";
import { PALETTE, PALETTE_KEYS, paletteGradientStyle } from "@/lib/communities/palette";
import { requirePanelAccess } from "@/lib/panel/access";
import {
  runTrustedHostPromotionAction,
  setInviteLimitsEnabledAction,
  setTrustedHostPromotionAction,
  updateSettingsAction,
} from "@/lib/panel/actions";
import { getCommunitySettings, type AccessMode } from "@/lib/panel/service";
import { canEditSettings, canExportCommunity } from "@/lib/policy";
import { TRUSTED_HOST_RULES } from "@/lib/promotion/rules";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads the member's session and the community's settings per request - never prerendered.
export const instant = false;

type SettingsPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
};

const ACCESS_LABELS: Record<AccessMode, string> = {
  public: "pública: cualquiera puede entrar",
  request: "con solicitud: alguien del equipo aprueba",
  invite_only: "solo por invitación",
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

  return (
    <PanelShell ctx={ctx} active="ajustes" title="ajustes" ok={ok} error={error}>
      {!settings ? (
        <p className="text-text-muted">no pudimos cargar los ajustes.</p>
      ) : !editable ? (
        <Card className="space-y-2">
          <p className="text-sm text-text-primary">solo los admins cambian los ajustes de la comunidad.</p>
          <p className="text-sm text-text-muted">nombre: {settings.name}</p>
          <p className="text-sm text-text-muted">entrada: {ACCESS_LABELS[settings.accessMode]}</p>
        </Card>
      ) : (
        <form action={updateSettingsAction} className="space-y-4">
          <input type="hidden" name="slug" value={slug} />
          <TextField label="nombre de la comunidad" name="name" defaultValue={settings.name} required maxLength={60} />

          <fieldset className="space-y-2">
            <legend className="text-sm text-text-muted">color</legend>
            <div className="flex flex-wrap gap-3">
              {PALETTE_KEYS.map((key) => (
                <label key={key} className="flex flex-col items-center gap-1 text-xs text-text-muted">
                  <span className="h-10 w-10 rounded-full" style={paletteGradientStyle(key)} />
                  <input type="radio" name="accent_key" value={key} defaultChecked={(settings.accentKey ?? "sunset") === key} />
                  {PALETTE[key].label}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm text-text-muted">quién puede entrar</legend>
            {(Object.keys(ACCESS_LABELS) as AccessMode[]).map((mode) => (
              <label key={mode} className="flex items-center gap-2 text-sm text-text-primary">
                <input type="radio" name="access_mode" value={mode} defaultChecked={settings.accessMode === mode} />
                {ACCESS_LABELS[mode]}
              </label>
            ))}
          </fieldset>

          <TextareaField label="reglas de la comunidad" name="rules" rows={6} defaultValue={settings.rules ?? ""} maxLength={2000} />

          <SubmitButton variant="primary" className="w-full">
            guardar ajustes
          </SubmitButton>
        </form>
      )}

      {settings && editable ? (
        <section className="mt-6 space-y-3" data-testid="promotion-settings">
          <h2 className="text-lg font-semibold lowercase">host de confianza</h2>
          <p className="text-sm text-text-muted">
            en automático, cada noche pasa a host de confianza quien tiene {TRUSTED_HOST_RULES.minHostedPlans}+ planes hechos, un promedio de{" "}
            {TRUSTED_HOST_RULES.minAverageHostRating.toFixed(1)}+ con {TRUSTED_HOST_RULES.minResponses}+ respuestas, {TRUSTED_HOST_RULES.minDaysInCommunity}+ días en la
            comunidad y ningún reporte confirmado. en manual solo lo decide el equipo.
          </p>
          <form action={setTrustedHostPromotionAction} className="space-y-2">
            <input type="hidden" name="slug" value={slug} />
            <label className="flex items-center gap-2 text-sm text-text-primary">
              <input type="radio" name="mode" value="auto" defaultChecked={settings.trustedHostPromotion === "auto"} />
              automática
            </label>
            <label className="flex items-center gap-2 text-sm text-text-primary">
              <input type="radio" name="mode" value="manual" defaultChecked={settings.trustedHostPromotion === "manual"} />
              manual
            </label>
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
        <section className="mt-6 space-y-3" data-testid="invite-limits-settings">
          <h2 className="text-lg font-semibold lowercase">límite de invitaciones</h2>
          <p className="text-sm text-text-muted">
            con el límite activo, cada miembro puede sumar hasta 5 personas por mes con su link y cada host de
            confianza hasta 20; organizadores y admins no tienen límite (spec 3.5). apagarlo saca el límite para
            toda la comunidad.
          </p>
          <form action={setInviteLimitsEnabledAction} className="space-y-2">
            <input type="hidden" name="slug" value={slug} />
            <label className="flex items-center gap-2 text-sm text-text-primary">
              <input type="radio" name="enabled" value="true" defaultChecked={settings.inviteLimitsEnabled} />
              activo
            </label>
            <label className="flex items-center gap-2 text-sm text-text-primary">
              <input type="radio" name="enabled" value="false" defaultChecked={!settings.inviteLimitsEnabled} />
              apagado
            </label>
            <SubmitButton variant="secondary">
              guardar
            </SubmitButton>
          </form>
        </section>
      ) : null}

      {canExportCommunity(ctx.role) ? (
        <Card className="mt-6 space-y-3" data-testid="community-export">
          <h2 className="text-lg font-semibold lowercase">exportar datos de la comunidad</h2>
          <p className="text-sm text-text-muted">
            descargá la comunidad en csv: quiénes son los miembros, quién fue a cada plan y qué feedback dejaron. el feedback se exporta anónimo, como
            en el resto de barrio.
          </p>
          <ul className="space-y-2 text-sm">
            <li>
              <a className="text-highlight underline" href={`/c/${slug}/panel/export/members`} download>
                descargar miembros (.csv)
              </a>
            </li>
            <li>
              <a className="text-highlight underline" href={`/c/${slug}/panel/export/attendance`} download>
                descargar asistencia (.csv)
              </a>
            </li>
            <li>
              <a className="text-highlight underline" href={`/c/${slug}/panel/export/feedback`} download>
                descargar feedback (.csv)
              </a>
            </li>
          </ul>
        </Card>
      ) : null}
    </PanelShell>
  );
}
