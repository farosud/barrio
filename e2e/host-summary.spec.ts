import { expect, test } from "@playwright/test";
import { joinFaroAndVerify } from "./helpers";

// The host's own plan page: no RSVP buttons or "por qué te recomendamos" card, but a summary of the guests.
test("a host sees a guest summary instead of the RSVP buttons on their own plan", async ({ browser }) => {
  const hostContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  await joinFaroAndVerify(hostPage, "host-summary-host");

  await hostPage.goto("/c/faro/propose/form");
  await hostPage.getByRole("button", { name: "crear sin link" }).click();
  await hostPage.getByLabel("nombre del plan").fill("juntada con resumen e2e");
  await hostPage.getByLabel("lugar").fill("plaza independencia");
  await hostPage.getByText("mandar a todos").click();
  await hostPage.getByRole("button", { name: "publicar en faro" }).click();
  await expect(hostPage.getByText("publicado en faro")).toBeVisible();
  await hostPage.getByRole("link", { name: "ver mi propuesta" }).click();
  await hostPage.waitForURL(/\/events\//);
  const eventUrl = hostPage.url();

  const summary = hostPage.getByTestId("host-summary");
  await expect(summary.getByText("0 de 12 van · 0 quizás · 0 en espera")).toBeVisible();
  await expect(summary.getByText("todavía no se anotó nadie.")).toBeVisible();
  await expect(summary.getByRole("link", { name: /check-in/ })).toBeVisible();
  await expect(hostPage.getByRole("button", { name: "voy", exact: true })).toHaveCount(0);
  await expect(hostPage.getByRole("button", { name: "quizás", exact: true })).toHaveCount(0);
  await expect(hostPage.getByText("por qué te recomendamos este plan")).toHaveCount(0);

  const guestContext = await browser.newContext();
  const guestPage = await guestContext.newPage();
  await joinFaroAndVerify(guestPage, "host-summary-guest");
  await guestPage.goto(eventUrl);
  // The guest still gets the member view.
  await expect(guestPage.getByText("por qué te recomendamos este plan")).toBeVisible();
  await guestPage.getByRole("button", { name: "voy" }).click();
  await expect(guestPage.getByText("voy ✓")).toBeVisible();

  await hostPage.reload();
  await expect(summary.getByText("1 de 12 van · 0 quizás · 0 en espera")).toBeVisible();
  await expect(summary.getByText("van: sin nombre")).toBeVisible();
  // The host reads who is going in "tu plan"; the guest-only "confirmá para ver quiénes" nudge makes no sense for them.
  await expect(hostPage.getByText(/confirmá para ver quiénes/)).toHaveCount(0);

  await hostContext.close();
  await guestContext.close();
});
