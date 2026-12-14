import { PALETTE_KEYS, type PaletteKey } from "./palette";
import { MAX_ORGANIZER_INVITES, MIN_ORGANIZER_INVITES, type CommunityAccessMode } from "./create-community-validation";

// The create-community wizard keeps its answers here (sessionStorage, per tab)
// so a reload does not send an organizer back to step 1 with an empty form.
export const WIZARD_DRAFT_KEY = "barrio.create-community-draft";

export type WizardDraft = {
  step: number;
  name: string;
  slug: string;
  slugTouched: boolean;
  accentKey: PaletteKey;
  accessMode: CommunityAccessMode;
  organizerInvites: number;
  rules: string;
};

const ACCESS_MODES: CommunityAccessMode[] = ["public", "request", "invite_only"];

/** A stored draft, or null when there is none or it does not look like one (never trusts what is in storage). */
export function parseWizardDraft(raw: string | null | undefined, defaults: WizardDraft): WizardDraft | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const draft = value as Record<string, unknown>;
  const step = typeof draft.step === "number" && Number.isInteger(draft.step) ? Math.min(5, Math.max(1, draft.step)) : defaults.step;
  const accent = PALETTE_KEYS.find((key) => key === draft.accentKey) ?? defaults.accentKey;
  const accessMode = ACCESS_MODES.find((mode) => mode === draft.accessMode) ?? defaults.accessMode;
  const invites = typeof draft.organizerInvites === "number" && Number.isInteger(draft.organizerInvites) ? draft.organizerInvites : defaults.organizerInvites;
  return {
    step,
    name: typeof draft.name === "string" ? draft.name.slice(0, 120) : defaults.name,
    slug: typeof draft.slug === "string" ? draft.slug.slice(0, 60) : defaults.slug,
    slugTouched: draft.slugTouched === true,
    accentKey: accent,
    accessMode,
    organizerInvites: Math.max(MIN_ORGANIZER_INVITES, Math.min(MAX_ORGANIZER_INVITES, invites)),
    rules: typeof draft.rules === "string" ? draft.rules : defaults.rules,
  };
}
