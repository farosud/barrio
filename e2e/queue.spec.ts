import { expect, test, type Page } from "@playwright/test";
import { joinFaroAndVerify, promoteToOrganizer } from "./helpers";

// Scopes to the one queue card for a given proposal title - the queue can
// (and, across this file's tests, does) hold more than one pending item,
// so every assertion/action below is scoped to the right card rather than
// to the page as a whole.
function queueCard(page: Page, title: string) {
  return page.locator('[data-slot="card"]').filter({ hasText: title });
}

/** Proposes a workshop (always pending approval for a plain member) and returns its event detail URL. */
async function proposeWorkshop(page: Page, title: string): Promise<string> {
  await page.goto("/c/faro/propose/form");
  await page.getByRole("button", { name: "crear sin link" }).click();
  await page.getByLabel("nombre del plan").fill(title);
  await page.getByRole("button", { name: "taller", exact: true }).click();
  await page.getByLabel("lugar").fill("cowork centro");
  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "enviar a revisión" }).click();
  await expect(page.getByText("enviado a revisión")).toBeVisible();

  await page.getByRole("link", { name: "ver mi propuesta" }).click();
  await page.waitForURL(/\/c\/faro\/events\/.+/);
  return page.url();
}

test("an organizer approves a member's workshop from the queue, and it leaves the queue", async ({ browser }) => {
  const proposerContext = await browser.newContext();
  const proposerPage = await proposerContext.newPage();
  await joinFaroAndVerify(proposerPage, "queue-proposer");
  await proposeWorkshop(proposerPage, "taller de la cola e2e");

  const organizerContext = await browser.newContext();
  const organizerPage = await organizerContext.newPage();
  const organizerEmail = await joinFaroAndVerify(organizerPage, "queue-organizer");
  await promoteToOrganizer(organizerEmail, "faro");

  await organizerPage.goto("/c/faro/panel");
  await expect(organizerPage.getByTestId("pending-approvals")).not.toContainText("nada esperando");

  await organizerPage.goto("/c/faro/queue");
  await expect(organizerPage.getByRole("heading", { name: "para aprobar" })).toBeVisible();

  const card = queueCard(organizerPage, "taller de la cola e2e");
  await expect(card.getByText("necesita aprobación")).toBeVisible();
  await expect(card.getByTestId("queue-place")).toContainText("cowork centro");
  await expect(card.getByRole("link", { name: "taller de la cola e2e" })).toHaveAttribute("href", /\/c\/faro\/events\/.+/);
  await card.getByRole("button", { name: "aprobar" }).click();

  await organizerPage.waitForURL(/\/queue\?decided=1/);
  await expect(organizerPage.getByText("listo, guardamos tu decisión.")).toBeVisible();
  await expect(queueCard(organizerPage, "taller de la cola e2e")).toHaveCount(0);

  await proposerContext.close();
  await organizerContext.close();
});

test("a member without organizer rights sees the queue is not for them", async ({ page }) => {
  await joinFaroAndVerify(page, "queue-member");

  await page.goto("/c/faro/queue");
  await expect(page.getByText("esta cola es solo para organizadores y admins.")).toBeVisible();
  await expect(page.getByRole("button", { name: "aprobar" })).toHaveCount(0);
});

test("an organizer declining a proposal keeps it unpublished and records the note", async ({ browser }) => {
  const proposerContext = await browser.newContext();
  const proposerPage = await proposerContext.newPage();
  await joinFaroAndVerify(proposerPage, "queue-decline-proposer");
  const eventUrl = await proposeWorkshop(proposerPage, "taller a rechazar e2e");
  await expect(proposerPage.getByText("todavía no lo revisaron.")).toBeVisible();

  const organizerContext = await browser.newContext();
  const organizerPage = await organizerContext.newPage();
  const organizerEmail = await joinFaroAndVerify(organizerPage, "queue-decline-organizer");
  await promoteToOrganizer(organizerEmail, "faro");

  await organizerPage.goto("/c/faro/queue");
  const card = queueCard(organizerPage, "taller a rechazar e2e");
  await card.getByPlaceholder(/nota para quien propuso/).fill("no corresponde para faro ahora.");
  await card.getByRole("button", { name: "rechazar" }).click();

  await organizerPage.waitForURL(/\/queue\?decided=1/);
  await expect(queueCard(organizerPage, "taller a rechazar e2e")).toHaveCount(0);

  // The proposer sees the decline and the organizer's note on their own event's page.
  await proposerPage.goto(eventUrl);
  await expect(proposerPage.getByText("rechazado:")).toBeVisible();
  await expect(proposerPage.getByText("no corresponde para faro ahora.")).toBeVisible();

  await proposerContext.close();
  await organizerContext.close();
});

test("declining without a note says a note is needed and leaves the proposal in the queue", async ({ browser }) => {
  const proposerContext = await browser.newContext();
  const proposerPage = await proposerContext.newPage();
  await joinFaroAndVerify(proposerPage, "queue-nonote-proposer");
  await proposeWorkshop(proposerPage, "taller sin nota e2e");

  const organizerContext = await browser.newContext();
  const organizerPage = await organizerContext.newPage();
  const organizerEmail = await joinFaroAndVerify(organizerPage, "queue-nonote-organizer");
  await promoteToOrganizer(organizerEmail, "faro");

  await organizerPage.goto("/c/faro/queue");
  await queueCard(organizerPage, "taller sin nota e2e").getByRole("button", { name: "rechazar" }).click();

  await organizerPage.waitForURL(/\/queue\?error=note_required/);
  // The error sits under that card's note field, not at the top of the page.
  const noteError = queueCard(organizerPage, "taller sin nota e2e").getByRole("alert");
  await expect(noteError).toHaveText("para rechazar o pedir cambios, escribí una nota para quien propuso.");
  await expect(queueCard(organizerPage, "taller sin nota e2e")).toHaveCount(1);

  await proposerContext.close();
  await organizerContext.close();
});

