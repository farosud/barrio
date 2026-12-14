import { expect, test } from "@playwright/test";
import { joinFaroAndVerify } from "./helpers";

test("block from the attendee list hides the blocked member's plan, then unblocking restores it", async ({ browser }) => {
  const hostContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  await joinFaroAndVerify(hostPage, "safety-host");

  // A unique title per run - e2e data accumulates across runs in the
  // local stack (no db:reset between specs), so a literal title could
  // collide with a leftover event from an earlier run hosted by someone
  // this run's blocker never blocked.
  const planTitle = `plan de host e2e ${Date.now()}`;

  await hostPage.goto("/c/faro/propose");
  await hostPage.getByRole("button", { name: "crear sin link" }).click();
  await hostPage.getByLabel("nombre del plan").fill(planTitle);
  await hostPage.getByLabel("lugar").fill("plaza independencia");
  await hostPage.getByText("mandar a todos").click();
  await hostPage.getByRole("button", { name: "publicar en faro" }).click();
  await expect(hostPage.getByText("publicado en faro")).toBeVisible();
  await hostPage.getByRole("link", { name: "ver mi propuesta" }).click();
  await hostPage.waitForURL(/\/events\//);
  const eventUrl = hostPage.url();

  // The host RSVPs "voy" to their own plan so they show up in the
  // attendee list (get_event_attendees() excludes the caller themself).
  await hostPage.getByRole("button", { name: "voy" }).click();
  await expect(hostPage.getByText("voy ✓")).toBeVisible();

  const blockerContext = await browser.newContext();
  const blockerPage = await blockerContext.newPage();
  await joinFaroAndVerify(blockerPage, "safety-blocker");
  await blockerPage.goto(eventUrl);
  await blockerPage.getByRole("button", { name: "voy" }).click();
  await expect(blockerPage.getByText("voy ✓")).toBeVisible();

  await blockerPage.reload();
  await expect(blockerPage.getByText("quién va")).toBeVisible();
  await blockerPage.getByRole("link", { name: "sin nombre" }).first().click();
  await blockerPage.waitForURL(/\/members\//);

  await blockerPage.getByText("bloquear a esta persona", { exact: true }).click();
  await blockerPage.getByRole("button", { name: "sí, bloquear" }).click();
  await expect(blockerPage.getByText("listo, bloqueada.")).toBeVisible();

  // The blocked host's plan disappears from the feed entirely.
  await blockerPage.goto("/c/faro");
  await expect(blockerPage.getByText(planTitle)).toHaveCount(0);
  const response = await blockerPage.goto(eventUrl);
  expect(response?.status()).toBe(404);

  // Unblocking from /profile/blocks restores it.
  await blockerPage.goto("/profile/blocks");
  await blockerPage.getByRole("button", { name: "desbloquear" }).click();
  await expect(blockerPage.getByText("listo, desbloqueada.")).toBeVisible();

  await blockerPage.goto("/c/faro");
  await expect(blockerPage.getByText(planTitle)).toBeVisible();

  await hostContext.close();
  await blockerContext.close();
});

test("report a person from the member profile page shows up in mis reportes", async ({ browser }) => {
  const hostContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  await joinFaroAndVerify(hostPage, "safety-report-host");

  await hostPage.goto("/c/faro/propose");
  await hostPage.getByRole("button", { name: "crear sin link" }).click();
  await hostPage.getByLabel("nombre del plan").fill("plan reportable e2e");
  await hostPage.getByLabel("lugar").fill("plaza independencia");
  await hostPage.getByText("mandar a todos").click();
  await hostPage.getByRole("button", { name: "publicar en faro" }).click();
  await expect(hostPage.getByText("publicado en faro")).toBeVisible();
  await hostPage.getByRole("link", { name: "ver mi propuesta" }).click();
  await hostPage.waitForURL(/\/events\//);
  const eventUrl = hostPage.url();

  const reporterContext = await browser.newContext();
  const reporterPage = await reporterContext.newPage();
  await joinFaroAndVerify(reporterPage, "safety-reporter");
  await reporterPage.goto(eventUrl);

  // Secondary actions live in the plan's "más opciones" sheet (design-04).
  await reporterPage.getByRole("button", { name: "más opciones" }).click();
  await reporterPage.getByText("reportar o bloquear a quien organiza", { exact: true }).click();
  await reporterPage.getByRole("radio", { name: "acoso" }).check();
  await reporterPage.getByRole("button", { name: "reportar a quien organiza" }).click();
  await expect(reporterPage.getByText("gracias, lo revisamos.")).toBeVisible();

  await reporterPage.goto("/profile/reports");
  await expect(reporterPage.getByText("reportaste una persona")).toBeVisible();
  await expect(reporterPage.getByText("acoso")).toBeVisible();
  await expect(reporterPage.getByText("recibido")).toBeVisible();

  await hostContext.close();
  await reporterContext.close();
});
