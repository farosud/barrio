import { expect, test, type Page } from "@playwright/test";
import { completeOnboarding } from "./helpers";

/** Requests that would mean the feed page was fetched again (a navigation or an RSC payload for /c/faro). */
function trackFeedFetches(page: Page) {
  const fetches: string[] = [];
  const navigations: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/c/faro") fetches.push(request.method() + " " + url.pathname + url.search);
  });
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) navigations.push(frame.url());
  });
  return { fetches, navigations };
}

const formatChip = (page: Page, label: string) => page.locator('nav[aria-label="formato"]').getByRole("button", { name: label, exact: true });

test("switching todos / presencial / online and days filters in the browser, with no request to the feed", async ({ page }) => {
  await completeOnboarding(page, "feed-filters");
  await page.goto("/c/faro");
  await expect(formatChip(page, "todos")).toHaveAttribute("aria-current", "true");

  const tracker = trackFeedFetches(page);

  await formatChip(page, "online").click();
  await expect(page).toHaveURL(/\/c\/faro\?format=online$/);
  await expect(formatChip(page, "online")).toHaveAttribute("aria-current", "true");
  await expect(formatChip(page, "todos")).not.toHaveAttribute("aria-current", "true");

  await formatChip(page, "presencial").click();
  await expect(page).toHaveURL(/\/c\/faro\?format=presencial$/);
  await expect(formatChip(page, "presencial")).toHaveAttribute("aria-current", "true");

  const day = page.getByTestId("day-strip-day").nth(2);
  await day.click();
  await expect(day).toHaveAttribute("aria-current", "date");
  await expect(page).toHaveURL(/\/c\/faro\?format=presencial&day=\d{4}-\d{2}-\d{2}$/);

  await formatChip(page, "todos").click();
  await expect(page).toHaveURL(/\/c\/faro\?day=\d{4}-\d{2}-\d{2}$/);
  await expect(formatChip(page, "todos")).toHaveAttribute("aria-current", "true");

  // Back goes to the previous filter, forward returns.
  await page.goBack();
  await expect(page).toHaveURL(/\/c\/faro\?format=presencial&day=/);
  await expect(formatChip(page, "presencial")).toHaveAttribute("aria-current", "true");
  await expect(day).toHaveAttribute("aria-current", "date");
  await page.goForward();
  await expect(page).toHaveURL(/\/c\/faro\?day=\d{4}-\d{2}-\d{2}$/);
  await expect(formatChip(page, "todos")).toHaveAttribute("aria-current", "true");

  // Let any late prefetch or refresh show up before checking.
  await page.waitForTimeout(1000);
  expect(tracker.fetches).toEqual([]);
  expect(tracker.navigations).toEqual([]);
});

test("a ?format= deep link renders filtered on first load", async ({ page }) => {
  await completeOnboarding(page, "feed-filters-deeplink");

  await page.goto("/c/faro?format=online");
  await expect(formatChip(page, "online")).toHaveAttribute("aria-current", "true");
  await expect(formatChip(page, "todos")).not.toHaveAttribute("aria-current", "true");
  await page.reload();
  await expect(formatChip(page, "online")).toHaveAttribute("aria-current", "true");

  await page.goto("/c/faro?format=presencial");
  await expect(formatChip(page, "presencial")).toHaveAttribute("aria-current", "true");

  await page.goto("/c/faro?format=bogus");
  await expect(formatChip(page, "todos")).toHaveAttribute("aria-current", "true");
});
