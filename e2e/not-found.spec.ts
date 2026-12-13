import { expect, test } from "@playwright/test";
import { joinFaroAndVerify } from "./helpers";

test("a malformed event id in the URL is a 404 on every event screen, not a server error", async ({ page }) => {
  await joinFaroAndVerify(page, "bad-event-id");

  for (const path of ["", "/edit", "/check-in", "/feedback", "/ticket"]) {
    await page.goto("/c/faro/events/not-a-uuid" + path);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
  }
});
