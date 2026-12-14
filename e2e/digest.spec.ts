import { expect, test } from "@playwright/test";
import { createCommunityDirect, createPublishedGoingEvent, joinFaroAndVerify } from "./helpers";

// P0G-13: the weekly digest preview and its off switch in
// /profile/notifications (spec 3.10). The real send (in-app + push, Monday
// 09:00 local, deduped per ISO week) is unit and pgTAP tested
// (lib/digest/*.test.ts, supabase/tests/digest_test.sql) - nothing here
// waits for an actual Monday.

test("the digest preview shows this week's real picks, computed live", async ({ page }) => {
  const email = await joinFaroAndVerify(page, "digest-preview");

  // A brand-new community of this member's own, rather than the real
  // seeded 'faro' that every other spec in this suite also publishes
  // plans into: the feed only ever picks the top 3 for the digest, and a
  // shared community run after enough other specs would have more than 3
  // real plans already, making "our own plan is in the top 3" flaky. Here
  // it is the only plan that exists all week, so it is always a pick.
  const uniqueId = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  const slug = `digest-preview-${uniqueId}`;
  await createCommunityDirect(email, slug, `resumen e2e ${uniqueId}`, "invite_only", "reglas de prueba");
  await createPublishedGoingEvent(email, slug, "plan de resumen e2e");

  await page.goto("/profile/notifications");
  await expect(page.getByRole("heading", { name: "configurar avisos" })).toBeVisible();

  const preview = page.getByTestId("digest-preview");
  await expect(preview).toBeVisible();
  await expect(preview).toContainText("plan de resumen e2e");
  await expect(preview.getByRole("link", { name: "ver la semana →" })).toHaveAttribute("href", "/c/faro");
});

test("turning the weekly digest off is reflected in the settings and the preview right away", async ({ page }) => {
  await joinFaroAndVerify(page, "digest-off");
  await page.goto("/profile/notifications");

  await expect(page.getByRole("switch", { name: /tu resumen semanal.*en la app/, checked: true })).toBeVisible();
  await expect(page.getByTestId("digest-preview")).toContainText("lo recibís en avisos");

  await page.getByRole("switch", { name: /tu resumen semanal.*en la app/, checked: true }).click();
  await expect(page.getByRole("switch", { name: /tu resumen semanal.*en la app/, checked: false })).toBeVisible();
  await expect(page.getByTestId("digest-preview")).toContainText("ahora mismo lo tenés apagado");

  // Back on.
  await page.getByRole("switch", { name: /tu resumen semanal.*en la app/, checked: false }).click();
  await expect(page.getByRole("switch", { name: /tu resumen semanal.*en la app/, checked: true })).toBeVisible();
  await expect(page.getByTestId("digest-preview")).toContainText("lo recibís en avisos");
});
