import { expect, test } from "@playwright/test";
import { joinFaroAndVerify } from "./helpers";

test("requesting account deletion signs the member out, and signing back in restores it", async ({ page }) => {
  const email = await joinFaroAndVerify(page, "account-delete");

  await page.goto("/profile");
  await page.getByRole("link", { name: "eliminar mi cuenta" }).click();
  await page.waitForURL(/\/profile\/eliminar-cuenta/);
  await expect(page.getByRole("heading", { name: "eliminar mi cuenta" })).toBeVisible();

  await page.getByRole("button", { name: "sí, eliminar mi cuenta" }).click();
  await page.waitForURL(/\/welcome/);
  await expect(page.getByText(/pedimos eliminar tu cuenta/)).toBeVisible();

  // Signed out for real: a protected page bounces back to welcome.
  await page.goto("/c/faro");
  await page.waitForURL(/\/welcome/);

  // Signing back in within the grace period restores the account automatically.
  await page.goto("/sign-in");
  await page.getByLabel("email").fill(email);
  await page.getByLabel("contraseña").fill("testpassword123");
  await page.getByRole("button", { name: "iniciar sesión" }).click();

  await page.waitForURL(/\/account-restored/);
  await expect(page.getByRole("heading", { name: "¡ey! recuperamos tu cuenta" })).toBeVisible();

  await page.getByRole("link", { name: "seguir →" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/welcome") && !url.pathname.startsWith("/account-restored"));
});
