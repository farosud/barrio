import { expect, test } from "@playwright/test";
import { createUnsubscribeToken, getUnsubscribeSecret } from "../lib/notifications/unsubscribe-token";
import { createPublishedGoingEvent, getUserIdByEmail, joinFaroAndVerify } from "./helpers";

// Ticket 010: real HTTP checks against the running `next dev` server (not
// just the Postgres-level checks in the pgTAP suite and
// lib/notifications/job.integration.test.ts) - the per-event ICS
// download, the private feed route before/after rotation, and the
// unsubscribe link.
test("per-event ICS download has the expected calendar fields", async ({ page }) => {
  const email = await joinFaroAndVerify(page, "icsdownload");
  const eventId = await createPublishedGoingEvent(email, "faro", "asado de prueba ics");

  const response = await page.context().request.get(`/c/faro/events/${eventId}/calendar.ics`);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/calendar");

  const body = await response.text();
  expect(body).toContain("BEGIN:VCALENDAR");
  expect(body).toContain(`UID:event-${eventId}@barrio.local`);
  expect(body).toContain("SUMMARY:asado de prueba ics");
});

test("the private calendar feed works, then 404s immediately after rotation", async ({ page }) => {
  const email = await joinFaroAndVerify(page, "icsfeed");
  await createPublishedGoingEvent(email, "faro", "plan del feed privado");

  await page.goto("/profile/calendar");
  await page.getByRole("button", { name: "generar mi link" }).click();

  await expect(page.getByText(/tenés un link activo/)).toBeVisible();
  await expect(page.getByText("todavía no generaste un link")).toHaveCount(0);

  const feedUrlText = await page.getByText(/\/calendar\/.+\.ics$/).textContent();
  const feedUrl = feedUrlText!.trim();
  expect(feedUrl).toMatch(/\/calendar\/[0-9a-f]{64}\.ics$/);

  const firstResponse = await page.context().request.get(feedUrl);
  expect(firstResponse.status()).toBe(200);
  expect(await firstResponse.text()).toContain("plan del feed privado");

  await page.goto("/profile/calendar");
  await page.getByRole("button", { name: "rotar link (invalida el anterior)" }).click();

  // Wait for the rotation to actually finish (the screen shows the new URL) before probing the old one.
  const newUrlLocator = page.getByText(/\/calendar\/.+\.ics$/);
  await expect(newUrlLocator).toBeVisible({ timeout: 15_000 });
  expect((await newUrlLocator.textContent())!.trim()).not.toBe(feedUrl);

  const rotatedResponse = await page.context().request.get(feedUrl);
  expect(rotatedResponse.status()).toBe(404);
});

test("the unsubscribe link turns the preference off without a session, and rejects a wrong token", async ({ page }) => {
  const email = await joinFaroAndVerify(page, "unsubscribe");
  const userId = await getUserIdByEmail(email);

  const secret = getUnsubscribeSecret(process.env);
  const validToken = createUnsubscribeToken(userId, "reminder", secret);

  // A brand new, logged-out request context - the whole point of this link is that it needs no session.
  const anonymousRequest = await page.context().browser()!.newContext();
  const okResponse = await anonymousRequest.request.get(`/unsubscribe?u=${userId}&type=reminder&s=${validToken}`);
  expect(okResponse.status()).toBe(200);
  expect(await okResponse.text()).toContain("baja");

  const badResponse = await anonymousRequest.request.get(`/unsubscribe?u=${userId}&type=reminder&s=wrongtoken`);
  expect(badResponse.status()).toBe(400);
  await anonymousRequest.close();
});
