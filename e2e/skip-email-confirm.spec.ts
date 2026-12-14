import { expect, test } from "@playwright/test";
import { uniqueEmail } from "./helpers";

// The test-only AUTH_SKIP_EMAIL_CONFIRM switch is off by default, and the e2e
// servers never set it. With it off, sign-up must behave exactly as before:
// land on the code screen, with no "saltar verificación" link.
test("sign-up still goes to the code screen, with no skip link, when the test switch is off", async ({ page }) => {
  const email = uniqueEmail("skip-confirm-off");
  await page.goto("/sign-up");
  await page.getByLabel("email").fill(email);
  await page.getByLabel("contraseña").fill("testpassword123");
  await page.getByRole("checkbox", { name: "confirmo que tengo 18 años o más." }).check();
  await page.getByLabel(/leí y acepto el código de conducta/).check();
  await page.getByRole("button", { name: "crear cuenta" }).click();

  await page.waitForURL(/\/verify/);
  await expect(page.getByLabel("código de 6 dígitos")).toBeVisible();
  await expect(page.getByRole("button", { name: "saltar verificación (modo prueba)" })).toHaveCount(0);
});
