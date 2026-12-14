import { expect, test } from "@playwright/test";
import { createPublishedGoingEvent, joinFaroAndVerify, openCheckinWindow, setDisplayName } from "./helpers";
import { PUSH_OFF_BASE_URL } from "./push-off-server";

/**
 * P0 gap (spec 3.16): "necesito ayuda" on a plan that is happening now, and
 * the static emergency-info screen. In-app only.
 */
test("emergency info is public and shows 911", async ({ page }) => {
  await page.goto("/ayuda");
  await expect(page.getByRole("heading", { name: "ayuda y emergencias" })).toBeVisible();
  await expect(page.getByTestId("emergency-911")).toContainText("911");
});

test("a going member asks for help during the plan and the host gets an in-app notice", async ({ browser }) => {
  const hostContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  const hostEmail = await joinFaroAndVerify(hostPage, "help-host");
  const eventId = await createPublishedGoingEvent(hostEmail, "faro", "plan con ayuda e2e");

  const guestContext = await browser.newContext();
  const guestPage = await guestContext.newPage();
  const guestEmail = await joinFaroAndVerify(guestPage, "help-guest");
  await setDisplayName(guestEmail, "ana ayuda");

  await guestPage.goto(`/c/faro/events/${eventId}`);
  await guestPage.getByRole("button", { name: "voy" }).click();
  await expect(guestPage.getByText("voy ✓")).toBeVisible();

  // Two days before the start: no help button yet.
  await expect(guestPage.getByTestId("help-button")).toHaveCount(0);

  await openCheckinWindow(eventId);
  await guestPage.goto(`/c/faro/events/${eventId}`);
  await guestPage.getByTestId("help-button").click();
  await guestPage.waitForURL(/\/ayuda$/);
  await expect(guestPage.getByTestId("emergency-911")).toContainText("911");

  await guestPage.getByRole("button", { name: /necesito ayuda: avisar/ }).click();
  await expect(guestPage.getByText(/avisamos a \d+ (persona|personas) de quienes organizan/)).toBeVisible();

  await hostPage.goto("/avisos");
  await expect(hostPage.getByText(/ana ayuda pidió ayuda en/)).toBeVisible();
  await expect(hostPage.getByText(/llamá al 911/)).toBeVisible();
});

// Hidden for now (Emi, 14 Dec 2026): the second e2e server runs with the
// default, HELP_BUTTON_ENABLED unset. The session from the main server is
// valid there too (same host, 127.0.0.1).
test("with the flag off, the help card is hidden and the help screen is a 404", async ({ browser }) => {
  const hostContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  const hostEmail = await joinFaroAndVerify(hostPage, "help-off-host");
  const eventId = await createPublishedGoingEvent(hostEmail, "faro", "plan con ayuda oculta e2e");

  const guestContext = await browser.newContext();
  const guestPage = await guestContext.newPage();
  await joinFaroAndVerify(guestPage, "help-off-guest");
  await guestPage.goto("/c/faro/events/" + eventId);
  await guestPage.getByRole("button", { name: "voy" }).click();
  await expect(guestPage.getByText("voy ✓")).toBeVisible();
  await openCheckinWindow(eventId);

  // Flag on (main server): the card shows while the plan is happening.
  await guestPage.goto("/c/faro/events/" + eventId);
  await expect(guestPage.getByTestId("help-button")).toBeVisible();

  // Flag off (second server): same plan, same member, no card.
  await guestPage.goto(PUSH_OFF_BASE_URL + "/c/faro/events/" + eventId);
  await expect(guestPage.getByText("voy ✓")).toBeVisible();
  await expect(guestPage.getByTestId("help-button")).toHaveCount(0);

  // The loading skeleton (design-09) streams the page, so notFound() shows the 404 screen with a 200 status: assert what the person sees.
  await guestPage.goto(PUSH_OFF_BASE_URL + "/c/faro/events/" + eventId + "/ayuda");
  await expect(guestPage.getByRole("heading", { name: "no encontramos esa página" })).toBeVisible();
});
