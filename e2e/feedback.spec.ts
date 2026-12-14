import { expect, test } from "@playwright/test";
import { backdateEvent, joinFaroAndVerify } from "./helpers";

async function proposeAndPublish(page: import("@playwright/test").Page, title: string): Promise<string> {
  await page.goto("/c/faro/propose/form");
  await page.getByRole("button", { name: "crear sin link" }).click();
  await page.getByLabel("nombre del plan").fill(title);
  await page.getByLabel("lugar").fill("plaza independencia");
  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await expect(page.getByText("publicado en faro")).toBeVisible();
  await page.getByRole("link", { name: "ver mi propuesta" }).click();
  await page.waitForURL(/\/events\//);
  const eventId = new URL(page.url()).pathname.split("/").pop();
  if (!eventId) throw new Error("could not read the new event id from the URL");
  return eventId;
}

test("attend, submit feedback, can't submit twice, and the host sees the aggregate gate", async ({ browser }) => {
  const hostContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  await joinFaroAndVerify(hostPage, "feedback-host");
  const eventId = await proposeAndPublish(hostPage, "cena de prueba e2e feedback");

  const attendeeContext = await browser.newContext();
  const attendeePage = await attendeeContext.newPage();
  await joinFaroAndVerify(attendeePage, "feedback-attendee");

  await attendeePage.goto("/c/faro");
  await attendeePage.getByText("cena de prueba e2e feedback").click();
  await attendeePage.waitForURL(/\/events\//);
  await attendeePage.getByRole("button", { name: "voy" }).click();
  await expect(attendeePage.getByText("voy ✓")).toBeVisible();

  // The plan hasn't ended yet, so there is no feedback prompt for either side.
  await expect(attendeePage.getByText("dejá tu feedback")).toHaveCount(0);

  await backdateEvent(eventId, 1);

  await attendeePage.reload();
  await attendeePage.getByText("dejá tu feedback").click();
  await attendeePage.waitForURL(/\/feedback$/);
  await expect(attendeePage.getByRole("heading", { name: "¿cómo estuvo?" })).toBeVisible();

  await attendeePage.getByRole("button", { name: "5", exact: true }).first().click();
  await attendeePage.getByRole("button", { name: "4", exact: true }).nth(1).click();
  await attendeePage.getByRole("button", { name: "buen ambiente" }).click();
  await attendeePage.getByPlaceholder("algo que el host tendría que saber").fill("buena onda, repetiría");
  await attendeePage.getByRole("button", { name: "enviar" }).click();
  await expect(attendeePage.getByText("gracias, ya lo anotamos")).toBeVisible();

  // Submitting again is blocked.
  await attendeePage.goto(`/c/faro/events/${eventId}/feedback`);
  await expect(attendeePage.getByText("ya dejaste tu feedback para este plan.")).toBeVisible();

  // The host never sees the individual response - only the aggregate gate, and
  // one response is not enough yet.
  await hostPage.goto(`/c/faro/events/${eventId}`);
  await expect(hostPage.getByText("feedback del plan")).toBeVisible();
  await expect(hostPage.getByText("todavía no hay suficientes respuestas")).toBeVisible();
  await expect(hostPage.getByText("buena onda, repetiría")).toHaveCount(0);

  // "Mis planes > pasados" shows the attendee has already left feedback.
  await attendeePage.goto("/c/faro/planes/pasados");
  await expect(attendeePage.getByText("cena de prueba e2e feedback")).toBeVisible();
  await expect(attendeePage.getByText("ya dejaste tu feedback")).toBeVisible();

  await hostContext.close();
  await attendeeContext.close();
});

test("a member who never RSVP'd going cannot submit feedback", async ({ browser }) => {
  const hostContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  await joinFaroAndVerify(hostPage, "feedback-host-2");
  const eventId = await proposeAndPublish(hostPage, "asado de prueba e2e sin ir");
  await backdateEvent(eventId, 1);

  const outsiderContext = await browser.newContext();
  const outsiderPage = await outsiderContext.newPage();
  await joinFaroAndVerify(outsiderPage, "feedback-outsider");

  await outsiderPage.goto(`/c/faro/events/${eventId}/feedback`);
  await expect(outsiderPage.getByText("solo quienes fueron a este plan pueden dejar feedback.")).toBeVisible();

  await hostContext.close();
  await outsiderContext.close();
});
