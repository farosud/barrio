"use server";

import { redirect } from "next/navigation";
import { changeMemberRole } from "@/lib/communities/roles";
import { revokeInvite, rotateInviteLink } from "@/lib/invites/service";
import { isPaletteKey } from "@/lib/communities/palette";
import type { MemberRole } from "@/lib/policy";
import { requirePanelAccess } from "./access";
import { panelErrorCode } from "./errors";
import {
  liftSuspension,
  reinstateMember,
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
async function run(slug: string, pageIn: string, okCode: string, work: () => Promise<void>, formData?: FormData): Promise<never> {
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
  redirect(failure ? `${base}${joiner}error=${failure}` : `${base}${joiner}ok=${okCode}`);
}

export async function setReportStatusAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const ctx = await requirePanelAccess(slug);
  const status = text(formData, "status");
  const next = status === "resuelto" ? "resuelto" : "en_revision";
  await run(slug, "/reportes", "report", () =>
    setReportStatus(ctx.supabase, text(formData, "report_id"), next, text(formData, "note")),
  );
}

export async function changeRoleAction(formData: FormData): Promise<void> {
  const slug = text(formData, "slug");
  const ctx = await requirePanelAccess(slug);
  const role = text(formData, "role") as MemberRole;
  await run(slug, "/miembros", "role", async () => {
    if (!ROLES.includes(role)) throw new Error("not allowed to set this role");
    await changeMemberRole(ctx.supabase, {
      communityId: ctx.communityId,
      targetUserId: text(formData, "user_id"),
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
  await run(slug, "/miembros", "reinstated", () =>
    reinstateMember(ctx.supabase, {
      communityId: ctx.communityId,
      targetUserId: text(formData, "user_id"),
      reason: text(formData, "reason"),
    }),
    formData,
  );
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
