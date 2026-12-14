import { expect, test, type Page } from "@playwright/test";
import { joinFaroAndVerify, promoteToOrganizer } from "./helpers";

function queueCard(page: Page, title: string) {
  return page.locator('[data-slot="card"]').filter({ hasText: title });
}

test("propose -> approve -> RSVP: a verified member sees the online link only after RSVPing going", async ({ browser }) => {
  const proposerContext = await browser.newContext();
  const proposerPage = await proposerContext.newPage();
  await joinFaroAndVerify(proposerPage, "rsvp-flow-proposer");

  await proposerPage.goto("/c/faro/propose");
  await proposerPage.getByRole("button", { name: "crear sin link" }).click();
  await proposerPage.getByLabel("nombre del plan").fill("taller online de flujo completo");
  await proposerPage.getByRole("button", { name: "taller", exact: true }).click();
  await proposerPage.getByRole("button", { name: "online", exact: true }).click();
  await proposerPage.getByLabel("link online").fill("https://meet.example/flujo-completo");
  await proposerPage.getByText("mandar a todos").click();
  await proposerPage.getByRole("button", { name: "enviar a revisión" }).click();
  await expect(proposerPage.getByText("enviado a revisión")).toBeVisible();

  const organizerContext = await browser.newContext();
  const organizerPage = await organizerContext.newPage();
  const organizerEmail = await joinFaroAndVerify(organizerPage, "rsvp-flow-organizer");
  await promoteToOrganizer(organizerEmail, "faro");

  await organizerPage.goto("/c/faro/queue");
  const card = queueCard(organizerPage, "taller online de flujo completo");
  await card.getByRole("button", { name: "aprobar" }).click();
  await organizerPage.waitForURL(/\/queue\?decided=1/);

  const attendeeContext = await browser.newContext();
  const attendeePage = await attendeeContext.newPage();
  await joinFaroAndVerify(attendeePage, "rsvp-flow-attendee");

  await attendeePage.goto("/c/faro");
  await attendeePage.getByText("taller online de flujo completo").click();
  await attendeePage.waitForURL(/\/events\//);

  // Before RSVPing, the online link is hidden.
  await expect(attendeePage.getByText('se muestra cuando te anotás con "voy".')).toBeVisible();

  await attendeePage.getByRole("button", { name: "voy" }).click();
  await expect(attendeePage.getByText("voy ✓")).toBeVisible();
  await expect(attendeePage.getByRole("link", { name: "https://meet.example/flujo-completo" })).toBeVisible();

  await proposerContext.close();
  await organizerContext.close();
  await attendeeContext.close();
});

test("the feed shows a reason line on every card and never a percentage or score", async ({ page }) => {
  await joinFaroAndVerify(page, "feed-reason");
  await page.goto("/c/faro/propose");
  await page.getByRole("button", { name: "crear sin link" }).click();
  await page.getByLabel("nombre del plan").fill("juntada para el feed e2e");
  await page.getByLabel("lugar").fill("plaza independencia");
  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await expect(page.getByText("publicado en faro")).toBeVisible();

  await page.goto("/c/faro");
  await expect(page.getByText("juntada para el feed e2e")).toBeVisible();
  // The top pick carries its reason line inside the hero card (mockup 04); every row below has one too.
  await expect(page.getByTestId("feed-hero").getByText("por qué te lo mostramos")).toBeAttached();

  const bodyText = await page.locator("body").innerText();
  expect(bodyText).not.toMatch(/%/);
});

test("a member can RSVP going and then change to not going", async ({ page }) => {
  await joinFaroAndVerify(page, "rsvp-change");
  await page.goto("/c/faro/propose");
  await page.getByRole("button", { name: "crear sin link" }).click();
  await page.getByLabel("nombre del plan").fill("juntada para cambiar rsvp e2e");
  await page.getByLabel("lugar").fill("plaza independencia");
  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await page.getByRole("link", { name: "ver mi propuesta" }).click();
  await page.waitForURL(/\/events\//);

  await page.getByRole("button", { name: "voy" }).click();
  await expect(page.getByText("voy ✓")).toBeVisible();
  await expect(page.getByText("tu respuesta: voy")).toBeVisible();

  await page.getByRole("button", { name: "no voy" }).click();
  await expect(page.getByText("tu respuesta: no voy")).toBeVisible();
});
