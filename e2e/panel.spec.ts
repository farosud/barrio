import { expect, test, type Locator } from "@playwright/test";
import { insertUserReport, joinFaroAndVerify, promoteToOrganizer, setDisplayName } from "./helpers";

// The <details> keeps its open/closed state across the soft refresh a server action
// causes, so open it only when it is closed instead of blindly clicking the summary.
async function openManage(card: Locator): Promise<void> {
  const details = card.locator("details");
  if (!(await details.evaluate((el) => (el as HTMLDetailsElement).open))) {
    await card.getByText("gestionar").click();
  }
  await expect(details).toHaveJSProperty("open", true);
}

test("a plain member cannot open the panel", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await joinFaroAndVerify(page, "panel-plain");
  await page.goto("/c/faro/panel");
  await expect(page).toHaveURL(/\/c\/faro$/);
  await context.close();
});

test("an organizer resolves a report with a note and changes a member's role", async ({ browser }) => {
  // Four signed-in people and a dozen server actions: the default 60s is too tight on CI.
  test.setTimeout(180_000);
  const stamp = Date.now();
  const targetName = `Persona Reportada ${stamp}`;

  const targetContext = await browser.newContext();
  const targetPage = await targetContext.newPage();
  const targetEmail = await joinFaroAndVerify(targetPage, "panel-target");
  await setDisplayName(targetEmail, targetName);

  const reporterContext = await browser.newContext();
  const reporterPage = await reporterContext.newPage();
  const reporterEmail = await joinFaroAndVerify(reporterPage, "panel-reporter");
  await insertUserReport(reporterEmail, targetEmail, "faro");

  const organizerContext = await browser.newContext();
  const organizerPage = await organizerContext.newPage();
  const organizerEmail = await joinFaroAndVerify(organizerPage, "panel-organizer");
  await promoteToOrganizer(organizerEmail, "faro");

  // Reports: mark in review, then resolve with a note.
  await organizerPage.goto("/c/faro/panel/reportes");
  const card = organizerPage.getByTestId("report-card").filter({ hasText: targetName });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "marcar en revisión" }).click();
  await expect(organizerPage.getByText("listo, actualizamos el reporte.")).toBeVisible();

  const reviewed = organizerPage.getByTestId("report-card").filter({ hasText: targetName });
  await reviewed.getByLabel("nota de resolución").fill("hablamos con la persona");
  await reviewed.getByRole("button", { name: "resolver" }).click();
  await expect(organizerPage.getByText("listo, actualizamos el reporte.")).toBeVisible();

  // It left the open list and shows up under resolved, with the note.
  await expect(organizerPage.getByTestId("report-card").filter({ hasText: targetName })).toHaveCount(0);
  await organizerPage.goto("/c/faro/panel/reportes?estado=resuelto");
  await expect(organizerPage.getByTestId("report-card").filter({ hasText: targetName })).toContainText("hablamos con la persona");

  // The reporter sees the new status in "mis reportes".
  await reporterPage.goto("/profile/reports");
  await expect(reporterPage.getByText("resuelto").first()).toBeVisible();

  // Members: search by name, change the role with a reason.
  await organizerPage.goto(`/c/faro/panel/miembros?q=${encodeURIComponent(targetName)}`);
  const memberCard = organizerPage.getByTestId("member-card").filter({ hasText: targetName });
  await expect(memberCard).toBeVisible();
  await openManage(memberCard);
  await memberCard.getByLabel("nuevo rol").selectOption("trusted_host");
  await memberCard.getByLabel("motivo del cambio").fill("organiza buenos planes");
  await memberCard.getByRole("button", { name: "cambiar rol" }).click();
  await expect(organizerPage.getByText("listo, cambiamos el rol.")).toBeVisible();
  await expect(organizerPage.getByTestId("member-card").filter({ hasText: targetName })).toContainText("host de confianza");

  // An organizer cannot grant admin or remove people: those options are not even offered.
  await openManage(organizerPage.getByTestId("member-card").filter({ hasText: targetName }));
  await expect(organizerPage.getByRole("button", { name: "remover de la comunidad" })).toHaveCount(0);
  await expect(organizerPage.getByLabel("nuevo rol").locator("option", { hasText: "admin" })).toHaveCount(0);

  // Suspension for 7 days, then lifting it.
  const suspendCard = organizerPage.getByTestId("member-card").filter({ hasText: targetName });
  await suspendCard.getByLabel("motivo de la suspensión").fill("probando la suspensión");
  await suspendCard.getByRole("button", { name: "suspender" }).click();
  await organizerPage.waitForURL(/[?&](ok=suspended|error=)/, { timeout: 30_000 });
  expect(organizerPage.url()).toContain("ok=suspended");
  await expect(organizerPage.getByText("listo, suspendimos a esa persona.")).toBeVisible();
  await expect(organizerPage.getByTestId("member-card").filter({ hasText: targetName })).toContainText("suspendido hasta");

  // The suspended person is outside the community and told why.
  await targetPage.goto("/");
  await expect(targetPage.getByText("estás suspendido por un tiempo")).toBeVisible();

  await openManage(organizerPage.getByTestId("member-card").filter({ hasText: targetName }));
  await organizerPage.getByTestId("member-card").filter({ hasText: targetName }).getByRole("button", { name: "levantar suspensión" }).click();
  // The page already carries ?ok=suspended from the previous step, so wait for the
  // lift's own redirect (?ok=lifted) before reading the banner.
  await organizerPage.waitForURL(/[?&](ok=lifted|error=)/);
  expect(organizerPage.url()).toContain("ok=lifted");
  await expect(organizerPage.getByText("listo, levantamos la suspensión.")).toBeVisible();
  await expect(organizerPage.getByTestId("member-card").filter({ hasText: targetName })).not.toContainText("suspendido hasta");

  // The history on the panel home shows what happened.
  await organizerPage.goto("/c/faro/panel");
  await expect(organizerPage.getByText("suspensión", { exact: false }).first()).toBeVisible();
  await expect(organizerPage.getByText("cambió el rol de " + targetName + ": miembro → host de confianza")).toBeVisible();
  await expect(organizerPage.getByText("miembro → miembro")).toHaveCount(0);

  await Promise.all([targetContext.close(), reporterContext.close(), organizerContext.close()]);
});
