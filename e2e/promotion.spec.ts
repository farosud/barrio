import { expect, test } from "@playwright/test";
import { createCommunityDirect, joinFaroAndVerify } from "./helpers";

test("an admin switches trusted-host promotion to manual and runs a review in automatic mode", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const email = await joinFaroAndVerify(page, "promo-admin");
  const slug = `e2e-promo-${Date.now()}`;
  await createCommunityDirect(email, slug, "Promo e2e", "invite_only", "");

  await page.goto(`/c/${slug}/panel/ajustes`);
  const section = page.getByTestId("promotion-settings");
  await expect(section).toBeVisible();
  await expect(section.getByRole("radio", { name: "automática" })).toBeChecked();

  // Nobody qualifies in a brand new community.
  await section.getByRole("button", { name: "revisar ahora" }).click();
  await expect(page.getByText("listo, por ahora nadie más cumple las reglas.")).toBeVisible();

  await page.getByTestId("promotion-settings").getByRole("radio", { name: "manual" }).check();
  await page.getByTestId("promotion-settings").getByRole("button", { name: "guardar" }).click();
  await expect(page.getByText("listo, guardamos cómo se promueve a host de confianza.")).toBeVisible();
  await expect(page.getByTestId("promotion-settings").getByRole("radio", { name: "manual" })).toBeChecked();
  await expect(page.getByTestId("promotion-settings").getByRole("button", { name: "revisar ahora" })).toHaveCount(0);

  await context.close();
});
