import { expect, test } from "@playwright/test";
import { joinFaroAndVerify, openCheckinWindow, setDisplayName } from "./helpers";

/** Proposes a casual meetup (always publishes immediately, per spec 3.5) and returns its event detail URL. */
async function proposeCasualMeetup(page: import("@playwright/test").Page, title: string): Promise<string> {
  await page.goto("/c/faro/propose/form");
  await page.getByRole("button", { name: "crear sin link" }).click();
  await page.getByLabel("nombre del plan").fill(title);
  await page.getByLabel("lugar").fill("club de barrio");
  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "publicar en faro" }).click();

  await expect(page.getByText("publicado en faro")).toBeVisible();
  await page.getByRole("link", { name: "ver mi propuesta" }).click();
  await page.waitForURL(/\/c\/faro\/events\/.+/);
  return page.url();
}

test("a host checks in a going attendee manually from the guest list", async ({ browser }) => {
  const hostContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  await joinFaroAndVerify(hostPage, "checkin-host");
  const eventUrl = await proposeCasualMeetup(hostPage, "asado e2e check-in");
  const eventId = eventUrl.split("/events/")[1];

  const attendeeContext = await browser.newContext();
  const attendeePage = await attendeeContext.newPage();
  const attendeeEmail = await joinFaroAndVerify(attendeePage, "checkin-attendee");
  await setDisplayName(attendeeEmail, "Asistente E2E");

  await attendeePage.goto(eventUrl);
  await attendeePage.getByRole("button", { name: "voy" }).click();
  await expect(attendeePage.getByText("tu respuesta: voy")).toBeVisible();

  // "mi entrada" shows a QR for a going attendee.
  await attendeePage.getByRole("link", { name: "ver mi código para el check-in →" }).click();
  await attendeePage.waitForURL(/\/ticket$/);
  await expect(attendeePage.getByTestId("checkin-qr").locator("svg")).toBeVisible();

  // Before the window opens the host is told so up front and the buttons wait; no tap-then-error.
  await hostPage.goto(`${eventUrl}/check-in`);
  await expect(hostPage.getByText(/el check-in abre 2 h antes del plan:/)).toBeVisible();
  await expect(hostPage.getByRole("button", { name: "check-in" }).first()).toBeDisabled();

  await openCheckinWindow(eventId);

  await hostPage.goto(`${eventUrl}/check-in`);
  await expect(hostPage.getByText("0 de 1 adentro")).toBeVisible();

  const guestRow = hostPage.locator('[data-slot="card"]').filter({ hasText: "Asistente E2E" });
  await expect(guestRow.getByText("no registrado")).toBeVisible();
  await guestRow.getByRole("button", { name: "check-in" }).click();

  await expect(hostPage.getByText("listo, Asistente E2E")).toBeVisible();
  await expect(hostPage.getByText("1 de 1 adentro")).toBeVisible();
  await expect(guestRow.getByRole("button", { name: "deshacer" })).toBeVisible();

  await hostContext.close();
  await attendeeContext.close();
});

test("a member who does not manage the plan sees the check-in page is not for them", async ({ browser }) => {
  const hostContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  await joinFaroAndVerify(hostPage, "checkin-host2");
  const eventUrl = await proposeCasualMeetup(hostPage, "asado e2e sin permiso");

  const memberContext = await browser.newContext();
  const memberPage = await memberContext.newPage();
  await joinFaroAndVerify(memberPage, "checkin-member");

  await memberPage.goto(`${eventUrl}/check-in`);
  await expect(memberPage.getByText("el check-in es solo para quien organiza este plan.")).toBeVisible();
  await expect(memberPage.getByRole("button", { name: "check-in" })).toHaveCount(0);

  await hostContext.close();
  await memberContext.close();
});
