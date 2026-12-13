import { expect, test } from "@playwright/test";
import { clearConductAcceptance, joinFaroAndVerify } from "./helpers";

test("a legacy member without a conduct acceptance is gated at /conducta on their next visit", async ({ page }) => {
  const email = await joinFaroAndVerify(page, "conduct-legacy");

  // joinFaroAndVerify already accepted the conduct checkbox at sign-up -
  // simulate a member who joined before that checkbox existed (every
  // seeded dummy account, really), the one state this retroactive gate
  // exists for.
  await clearConductAcceptance(email);

  await page.goto("/");
  await page.waitForURL(/\/conducta/);
  await expect(page.getByRole("heading", { name: "código de conducta" })).toBeVisible();

  await page.getByRole("checkbox", { name: "leí y acepto el código de conducta." }).check();
  await page.getByRole("button", { name: "aceptar y continuar" }).click();

  await page.waitForURL(/\/c\/faro|\/onboarding/);
});
