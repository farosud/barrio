import { expect, test } from "@playwright/test";
import { joinFaroAndVerify } from "./helpers";

test("a member can sign out from their profile and is sent back to the welcome screen", async ({ page }) => {
  await joinFaroAndVerify(page, "sign-out");

  await page.goto("/profile");
  await page.getByRole("button", { name: "cerrar sesión" }).click();
  await page.waitForURL(/\/welcome/);
  await expect(page.getByRole("heading", { name: "tu comunidad, fuera de la pantalla" })).toBeVisible();

  // The session is gone: a protected page bounces back to the welcome screen.
  await page.goto("/c/faro");
  await page.waitForURL(/\/welcome/);
});
