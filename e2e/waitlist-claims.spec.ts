import { expect, test, type Page } from "@playwright/test";
import { expireWaitlistOffer, joinFaroAndVerify } from "./helpers";

/**
 * The "no voy" button answers optimistically, so "tu respuesta: no voy" can show before the server has freed the seat.
 * Reload until the offer card is there instead of trusting a single reload to land after the write.
 */
async function expectOfferAfterReload(page: Page) {
  await expect(async () => {
    await page.reload();
    await expect(page.getByText("se liberó un lugar en este plan")).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

/**
 * Ticket P0G-14: the old instant-promotion waitlist (no e2e spec asserted
 * it directly - ticket 008's coverage for that was pgTAP-only, see
 * supabase/tests/set_rsvp_test.sql) is now a timed 6h claim offer. These
 * two cases drive the real browser end to end: a waitlisted member
 * receiving and claiming an offer, and an unclaimed offer expiring and
 * moving to the next person - using expireWaitlistOffer() (direct
 * Postgres, same pattern as backdateEvent/openCheckinWindow) instead of
 * waiting a real 6 hours.
 */
test("a waitlisted member receives and claims an offer when a seat opens", async ({ browser }) => {
  const hostContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  await joinFaroAndVerify(hostPage, "waitlist-claims-host");

  await hostPage.goto("/c/faro/propose");
  await hostPage.getByLabel("nombre del plan").fill("plan con un solo lugar e2e");
  await hostPage.getByLabel("lugar").fill("plaza independencia");
  await hostPage.getByLabel("cupo máximo").fill("1");
  await hostPage.getByText("mandar a todos").click();
  await hostPage.getByRole("button", { name: "publicar en faro" }).click();
  await hostPage.getByRole("link", { name: "ver mi propuesta" }).click();
  await hostPage.waitForURL(/\/events\//);
  const eventUrl = hostPage.url();

  const firstContext = await browser.newContext();
  const firstPage = await firstContext.newPage();
  await joinFaroAndVerify(firstPage, "waitlist-claims-first");
  await firstPage.goto(eventUrl);
  await firstPage.getByRole("button", { name: "voy" }).click();
  await expect(firstPage.getByText("voy ✓")).toBeVisible();

  const secondContext = await browser.newContext();
  const secondPage = await secondContext.newPage();
  await joinFaroAndVerify(secondPage, "waitlist-claims-second");
  await secondPage.goto(eventUrl);
  await secondPage.getByRole("button", { name: "anotarme en espera" }).click();
  await expect(secondPage.getByText("en espera ✓")).toBeVisible();
  // No seat is free yet - no offer card.
  await expect(secondPage.getByTestId("waitlist-offer")).toHaveCount(0);

  // The first person leaves - the seat frees, but does not promote anyone
  // outright: it opens a 6h claim window for the next waitlisted member.
  await firstPage.getByRole("button", { name: "no voy" }).click();
  await expect(firstPage.getByText("tu respuesta: no voy")).toBeVisible();

  await expectOfferAfterReload(secondPage);
  await expect(secondPage.getByText("en espera ✓")).toBeVisible();

  await secondPage.getByRole("button", { name: "lo quiero" }).click();
  await expect(secondPage.getByText("listo, confirmamos tu lugar.")).toBeVisible();
  await expect(secondPage.getByText("voy ✓")).toBeVisible();
  await expect(secondPage.getByTestId("waitlist-offer")).toHaveCount(0);

  await hostContext.close();
  await firstContext.close();
  await secondContext.close();
});

test("an unclaimed offer expires and moves to the next person on the waitlist", async ({ browser }) => {
  const hostContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  await joinFaroAndVerify(hostPage, "waitlist-expiry-host");

  await hostPage.goto("/c/faro/propose");
  await hostPage.getByLabel("nombre del plan").fill("plan para que expire la oferta e2e");
  await hostPage.getByLabel("lugar").fill("plaza independencia");
  await hostPage.getByLabel("cupo máximo").fill("1");
  await hostPage.getByText("mandar a todos").click();
  await hostPage.getByRole("button", { name: "publicar en faro" }).click();
  await hostPage.getByRole("link", { name: "ver mi propuesta" }).click();
  await hostPage.waitForURL(/\/events\//);
  const eventUrl = hostPage.url();
  const eventId = eventUrl.split("/events/")[1];

  const goingContext = await browser.newContext();
  const goingPage = await goingContext.newPage();
  await joinFaroAndVerify(goingPage, "waitlist-expiry-going");
  await goingPage.goto(eventUrl);
  await goingPage.getByRole("button", { name: "voy" }).click();
  await expect(goingPage.getByText("voy ✓")).toBeVisible();

  const firstContext = await browser.newContext();
  const firstPage = await firstContext.newPage();
  await joinFaroAndVerify(firstPage, "waitlist-expiry-first");
  await firstPage.goto(eventUrl);
  await firstPage.getByRole("button", { name: "anotarme en espera" }).click();
  await expect(firstPage.getByText("en espera ✓")).toBeVisible();

  const secondContext = await browser.newContext();
  const secondPage = await secondContext.newPage();
  await joinFaroAndVerify(secondPage, "waitlist-expiry-second");
  await secondPage.goto(eventUrl);
  await secondPage.getByRole("button", { name: "anotarme en espera" }).click();
  await expect(secondPage.getByText("en espera ✓")).toBeVisible();

  // The going member leaves - the seat frees and offers to the first
  // waitlisted member.
  await goingPage.getByRole("button", { name: "no voy" }).click();
  await expect(goingPage.getByText("tu respuesta: no voy")).toBeVisible();

  await expectOfferAfterReload(firstPage);
  await secondPage.reload();
  await expect(secondPage.getByTestId("waitlist-offer")).toHaveCount(0);

  // Simulate the 6h window lapsing without a claim.
  await expireWaitlistOffer(eventId);

  // Visiting the plan (the on-demand freshness check) resolves the lapsed
  // offer and moves it to the next person - the second waitlisted member.
  await expectOfferAfterReload(secondPage);

  await firstPage.reload();
  await expect(firstPage.getByTestId("waitlist-offer")).toHaveCount(0);
  await expect(firstPage.getByText("en espera ✓")).toBeVisible();

  await secondPage.getByRole("button", { name: "lo quiero" }).click();
  await expect(secondPage.getByText("listo, confirmamos tu lugar.")).toBeVisible();
  await expect(secondPage.getByText("voy ✓")).toBeVisible();

  await hostContext.close();
  await goingContext.close();
  await firstContext.close();
  await secondContext.close();
});
