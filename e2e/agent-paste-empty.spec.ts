import { expect, test } from "@playwright/test";
import { joinFaroAndVerify } from "./helpers";

test("submitting the agent step with nothing pasted says so instead of silently reloading", async ({ page }) => {
  await joinFaroAndVerify(page, "agent-paste-empty");

  await page.waitForURL(/\/onboarding\/interests/);
  await page.goto("/onboarding/agent");
  await page.getByRole("button", { name: "ver qué entendimos" }).click();

  await page.waitForURL(/\/onboarding\/agent\?error=empty/);
  await expect(page.getByText("no pegaste nada.")).toBeVisible();
});
