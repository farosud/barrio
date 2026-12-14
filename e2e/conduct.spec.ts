import { expect, test } from "@playwright/test";
import { clearAgeConfirmation, clearConductAcceptance, joinFaroAndVerify } from "./helpers";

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

test("a member who never confirmed they are 18+ (a Google sign-in) is gated and must tick the age box", async ({ page }) => {
  const email = await joinFaroAndVerify(page, "age-gate");
  await clearAgeConfirmation(email);

  await page.goto("/");
  await page.waitForURL(/\/conducta/);

  // The conduct was already accepted, so only the age box is asked for.
  await expect(page.getByRole("checkbox", { name: "confirmo que tengo 18 años o más." })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "leí y acepto el código de conducta." })).toHaveCount(0);

  await page.getByRole("checkbox", { name: "confirmo que tengo 18 años o más." }).check();
  await page.getByRole("button", { name: "aceptar y continuar" }).click();
  await page.waitForURL(/\/c\/faro|\/onboarding/);

  // Gate is gone for good.
  await page.goto("/");
  await expect(page).not.toHaveURL(/\/conducta/);
});
