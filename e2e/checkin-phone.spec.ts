import { expect, test } from "@playwright/test";
import { joinFaroAndVerify, openCheckinWindow } from "./helpers";

test("on a phone, an unnamed guest reads sin nombre and the paste button stays inside its card", async ({ browser }) => {
  const hostContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const hostPage = await hostContext.newPage();
  await joinFaroAndVerify(hostPage, "checkin-phone-host");

  await hostPage.goto("/c/faro/propose/form");
  await hostPage.getByRole("button", { name: "crear sin link" }).click();
  await hostPage.getByLabel("nombre del plan").fill("asado e2e sin nombre");
  await hostPage.getByLabel("lugar").fill("club de barrio");
  await hostPage.getByText("mandar a todos").click();
  await hostPage.getByRole("button", { name: "publicar en faro" }).click();
  await expect(hostPage.getByText("publicado en faro")).toBeVisible();
  await hostPage.getByRole("link", { name: "ver mi propuesta" }).click();
  await hostPage.waitForURL(/\/c\/faro\/events\/.+/);
  const eventUrl = hostPage.url();
  const eventId = eventUrl.split("/events/")[1];

  const guestContext = await browser.newContext();
  const guestPage = await guestContext.newPage();
  await joinFaroAndVerify(guestPage, "checkin-phone-guest");
  await guestPage.goto(eventUrl);
  await guestPage.getByRole("button", { name: "voy" }).click();
  await expect(guestPage.getByText("tu respuesta: voy")).toBeVisible();

  await openCheckinWindow(eventId);
  await hostPage.goto(eventUrl + "/check-in");

  await expect(hostPage.locator('[data-slot="card"]').filter({ hasText: "sin nombre" })).toBeVisible();

  const pasteRow = hostPage.getByLabel("pegá el código").locator("xpath=..");
  const card = pasteRow.locator("xpath=ancestor::div[contains(@class,'bg-bg-card')][1]");
  const cardBox = await card.boundingBox();
  const buttonBox = await pasteRow.getByRole("button", { name: "check-in" }).boundingBox();
  expect(cardBox).toBeTruthy();
  expect(buttonBox).toBeTruthy();
  expect(buttonBox!.x + buttonBox!.width).toBeLessThanOrEqual(cardBox!.x + cardBox!.width);

  await hostContext.close();
  await guestContext.close();
});
