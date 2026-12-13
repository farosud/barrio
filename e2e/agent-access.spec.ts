import { expect, test } from "@playwright/test";
import { joinFaroAndVerify } from "./helpers";

test("a new agent token shows in the list right away, not beside 'todavía no creaste ningún token'", async ({ page }) => {
  await joinFaroAndVerify(page, "agent-token-list");

  await page.goto("/profile/agent-access");
  await expect(page.getByText("todavía no creaste ningún token.")).toBeVisible();

  await page.getByLabel("nombre (para reconocerlo después)").fill("token e2e");
  await page.getByRole("button", { name: "crear token" }).click();

  await expect(page.getByText("copialo ahora")).toBeVisible();
  await expect(page.getByText("todavía no creaste ningún token.")).toHaveCount(0);
  await expect(page.getByText("token e2e").first()).toBeVisible();
});
