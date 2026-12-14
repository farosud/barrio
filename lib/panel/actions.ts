"use server";

import { redirect } from "next/navigation";
import { changeMemberRole } from "@/lib/communities/roles";
import { revokeInvite, rotateInviteLink } from "@/lib/invites/service";
import { isPaletteKey } from "@/lib/communities/palette";
import type { MemberRole } from "@/lib/policy";
import { refreshCommunityIdeas, setCommunityPurpose, type IdeasOutcome } from "@/lib/suggestions/community-purpose";
import { SUGGESTIONS_DEFAULT_CITY } from "@/lib/suggestions/config";
import { selectIdeaGenerator } from "@/lib/suggestions/idea-generator";
import { requirePanelAccess } from "./access";
import { panelErrorCode, reinstatedOkCode } from "./errors";
import {
  getCommunitySettings,
  liftSuspension,
  reinstateMember,
  runTrustedHostPromotion,
  setInviteLimitsEnabled,
  setTrustedHostPromotion,
  type PromotionMode,
  removeMember,
  setReportStatus,
  suspendMember,
  updateCommunitySettings,
  type AccessMode,
} from "./service";

const ROLES: MemberRole[] = ["member", "trusted_host", "organizer", "admin"];
const ACCESS_MODES: AccessMode[] = ["public", "request", "invite_only"];

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

/** Runs a panel write, then redirects back with ?ok=<code> or ?error=<code> (never the raw message). */
async function run(slug: string, pageIn: string, okCodeIn: string | (() => string), work: () => Promise<void>, formData?: FormData): Promise<never> {
  const q = formData ? text(formData, "q") : "";
  const page = q ? `${pageIn}?q=${encodeURIComponent(q)}` : pageIn;
  let failure: string | null = null;
  try {
    await work();
  } catch (error) {
    failure = panelErrorCode(error);
  }
  const base = `/c/${slug}/panel${page}`;
  const joiner = base.includes("?") ? "&" : "?";
  const okCode = typeof okCodeIn === "function" ? okCodeIn() : okCodeIn;
  redirect(failure ? `${base}${joiner}error=${failure}` : `${base}${joiner}ok=${okCode}`);
}

export async function setReportStatusAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const ctx = await requirePanelAccess(slug);
  const status = text(formData, "status");
  const next = status === "resuelto" ? "resuelto" : "en_revision";
  await run(slug, "/reportes", "report", () =>
    setReportStatus(ctx.supabase, text(formData, "report_id"), next, text(formData, "note"), next === "resuelto" ? formData.get("upheld") === "on" : undefined),
  );
}

export async function changeRoleAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const ctx = await requirePanelAccess(slug);
  const role = text(formData, "role") as MemberRole;
  await run(slug, "/miembros", "role", async () => {
    if (!ROLES.includes(role)) throw new Error("not allowed to set this role");
    const targetUserId = text(formData, "user_id");
    const { data: current } = await ctx.supabase
      .from("memberships")
      .select("role")
      .eq("community_id", ctx.communityId)
      .eq("user_id", targetUserId)
      .maybeSingle();
    if (current?.role === role) throw new Error("ya tiene ese rol");
    await changeMemberRole(ctx.supabase, {
      communityId: ctx.communityId,
      targetUserId,
      newRole: role,
      reason: text(formData, "reason"),
    });
  }, formData);
}

export async function suspendMemberAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const ctx = await requirePanelAccess(slug);
  await run(slug, "/miembros", "suspended", () =>
    suspendMember(ctx.supabase, {
      communityId: ctx.communityId,
      targetUserId: text(formData, "user_id"),
      days: Number(text(formData, "days")),
      reason: text(formData, "reason"),
    }),
    formData,
  );
}

export async function liftSuspensionAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const ctx = await requirePanelAccess(slug);
  await run(slug, "/miembros", "lifted", () =>
    liftSuspension(ctx.supabase, {
      communityId: ctx.communityId,
      targetUserId: text(formData, "user_id"),
      reason: text(formData, "reason") || "suspensión levantada",
    }),
    formData,
  );
}

export async function removeMemberAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const ctx = await requirePanelAccess(slug);
  await run(slug, "/miembros", "removed", () =>
    removeMember(ctx.supabase, {
      communityId: ctx.communityId,
      targetUserId: text(formData, "user_id"),
      reason: text(formData, "reason"),
    }),
    formData,
  );
}

export async function reinstateMemberAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const ctx = await requirePanelAccess(slug);
  let okCode = "reinstated";
  await run(slug, "/miembros", () => okCode, async () => {
    await reinstateMember(ctx.supabase, {
      communityId: ctx.communityId,
      targetUserId: text(formData, "user_id"),
      reason: text(formData, "reason"),
    });
    const settings = await getCommunitySettings(ctx.supabase, ctx.communityId);
    okCode = reinstatedOkCode(settings?.accessMode);
  }, formData);
}

export async function updateSettingsAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const ctx = await requirePanelAccess(slug);
  const accent = text(formData, "accent_key");
  const mode = text(formData, "access_mode") as AccessMode;
  await run(slug, "/ajustes", "settings", async () => {
    if (!isPaletteKey(accent)) throw new Error("elegí un color de la paleta");
    if (!ACCESS_MODES.includes(mode)) throw new Error("not allowed to set this role");
    await updateCommunitySettings(ctx.supabase, {
      communityId: ctx.communityId,
      name: text(formData, "name"),
      accentKey: accent,
      accessMode: mode,
      rules: String(formData.get("rules") ?? ""),
    });
  });
}

export async function revokePanelInviteAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const ctx = await requirePanelAccess(slug);
  await run(slug, "/invitaciones", "invite", async () => {
    await revokeInvite(ctx.supabase, text(formData, "invite_id"));
  });
}

export async function rotatePanelInviteAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const ctx = await requirePanelAccess(slug);
  await run(slug, "/invitaciones", "invite", async () => {
    await rotateInviteLink(ctx.supabase, text(formData, "invite_id"));
  });
}

export async function setTrustedHostPromotionAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const ctx = await requirePanelAccess(slug);
  const mode = text(formData, "mode") as PromotionMode;
  await run(slug, "/ajustes", "promotion_mode", async () => {
    if (mode !== "auto" && mode !== "manual") throw new Error("modo de promoción inválido");
    await setTrustedHostPromotion(ctx.supabase, ctx.communityId, mode);
  });
}

/** P0 gap (spec 3.5): admin-only toggle for whether this community enforces the monthly invite caps at all. */
export async function setInviteLimitsEnabledAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const ctx = await requirePanelAccess(slug);
  const enabled = text(formData, "enabled") === "true";
  await run(slug, "/ajustes", "invite_limits", async () => {
    await setInviteLimitsEnabled(ctx.supabase, ctx.communityId, enabled);
  });
}

export async function runTrustedHostPromotionAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const ctx = await requirePanelAccess(slug);
  let promoted = 0;
  await run(
    slug,
    "/ajustes",
    () => (promoted > 0 ? "promoted_some" : "promoted_none"),
    async () => {
      promoted = await runTrustedHostPromotion(ctx.supabase, ctx.communityId);
    },
  );
}

const IDEAS_OK: Record<IdeasOutcome, string> = {
  written: "purpose_ideas",
  cleared: "purpose_cleared",
  no_model: "purpose_no_model",
  failed: "purpose_ideas_failed",
};

/**
 * Admin-only: what the community is about. Saving it has a model write the
 * community's plan ideas from the text (one call per save); the proponer deck
 * then deals those instead of the general ideas.
 */
export async function setCommunityPurposeAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const ctx = await requirePanelAccess(slug);
  let outcome: IdeasOutcome = "failed";
  await run(
    slug,
    "/ajustes",
    () => IDEAS_OK[outcome],
    async () => {
      const purpose = await setCommunityPurpose(ctx.supabase, ctx.communityId, String(formData.get("purpose") ?? ""));
      outcome = await refreshCommunityIdeas(
        ctx.supabase,
        selectIdeaGenerator(),
        { id: ctx.communityId, name: ctx.communityName, city: SUGGESTIONS_DEFAULT_CITY },
        purpose,
      );
    },
  );
}
