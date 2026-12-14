import { expect, test } from "@playwright/test";
import { joinFaroAndVerify } from "./helpers";

// Titles are unique per run and per repeat: the local stack keeps e2e data
// between runs, and a repeated title would make the heading assertions ambiguous.
function uniqueTitle(base: string): string {
  return `${base} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

// After "volver al plan" the browser is still on /events/<id>/edit, which also
// matches /\/events\//, so wait for the detail URL itself (no /edit suffix).
const EVENT_DETAIL_URL = /\/events\/[0-9a-f-]+$/;

test("a host edits a plan, then cancels it", async ({ page }) => {
  await joinFaroAndVerify(page, "edit-cancel-host");

  await page.goto("/c/faro/propose/form");
  await page.getByRole("button", { name: "crear sin link" }).click();
  const originalTitle = uniqueTitle("asado original e2e");
  const editedTitle = uniqueTitle("asado editado e2e");
  await page.getByLabel("nombre del plan").fill(originalTitle);
  await page.getByLabel("lugar").fill("plaza independencia");
  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await expect(page.getByText("publicado en faro")).toBeVisible();

  await page.getByRole("link", { name: "ver mi propuesta" }).click();
  await page.waitForURL(/\/events\//);
  await expect(page.getByRole("heading", { name: originalTitle })).toBeVisible();

  // Edit: change the title and save.
  await page.getByRole("link", { name: "editar plan" }).click();
  await page.waitForURL(/\/edit$/);
  await expect(page.getByRole("heading", { name: "editar plan" })).toBeVisible();

  const titleField = page.getByLabel("nombre del plan");
  await titleField.fill("");
  await titleField.fill(editedTitle);
  await page.getByRole("button", { name: "guardar cambios" }).click();
  await expect(page.getByText("guardamos los cambios")).toBeVisible();

  await page.getByRole("link", { name: "volver al plan" }).click();
  await page.waitForURL(EVENT_DETAIL_URL);
  await expect(page.getByRole("heading", { name: editedTitle })).toBeVisible();

  // Cancel: confirmation plus an optional note.
  // Secondary actions live in the plan's "más opciones" sheet (design-04).
  await page.getByRole("button", { name: "más opciones" }).click();
  await page.getByText("cancelar plan", { exact: true }).click();
  await page.getByPlaceholder("nota para quienes se anotaron (opcional)").fill("se canceló por lluvia");
  await page.getByRole("button", { name: "sí, cancelar plan" }).click();

  // The action redirects to ?cancelled=1; wait for that navigation before reading the page.
  await page.waitForURL(/[?&]cancelled=1/);
  await expect(page.getByText("cancelaste el plan.")).toBeVisible();
  await expect(page.getByText("cancelado", { exact: true })).toBeVisible();

  // Cancelled: no more RSVP buttons and no "editar plan"/"cancelar plan" left.
  await expect(page.getByRole("button", { name: "voy", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "editar plan" })).toHaveCount(0);
});

test("an RSVP'd member sees cancelado after the host cancels the plan", async ({ browser }) => {
  const hostContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  await joinFaroAndVerify(hostPage, "edit-cancel-host2");

  await hostPage.goto("/c/faro/propose/form");
  await hostPage.getByRole("button", { name: "crear sin link" }).click();
  const planTitle = uniqueTitle("juntada para cancelar e2e");
  await hostPage.getByLabel("nombre del plan").fill(planTitle);
  await hostPage.getByLabel("lugar").fill("plaza independencia");
  await hostPage.getByText("mandar a todos").click();
  await hostPage.getByRole("button", { name: "publicar en faro" }).click();
  await expect(hostPage.getByText("publicado en faro")).toBeVisible();
  await hostPage.getByRole("link", { name: "ver mi propuesta" }).click();
  await hostPage.waitForURL(/\/events\//);
  const eventUrl = hostPage.url();

  const attendeeContext = await browser.newContext();
  const attendeePage = await attendeeContext.newPage();
  await joinFaroAndVerify(attendeePage, "edit-cancel-attendee");
  await attendeePage.goto(eventUrl);
  await attendeePage.getByRole("button", { name: "voy" }).click();
  await expect(attendeePage.getByText("voy ✓")).toBeVisible();

  await hostPage.goto(eventUrl);
  // Secondary actions live in the plan's "más opciones" sheet (design-04).
  await hostPage.getByRole("button", { name: "más opciones" }).click();
  await hostPage.getByText("cancelar plan", { exact: true }).click();
  await hostPage.getByRole("button", { name: "sí, cancelar plan" }).click();
  await hostPage.waitForURL(/[?&]cancelled=1/);
  await expect(hostPage.getByText("cancelaste el plan.")).toBeVisible();

  await attendeePage.goto(eventUrl);
  await expect(attendeePage.getByText("cancelado", { exact: true })).toBeVisible();
  await expect(attendeePage.getByRole("button", { name: "voy", exact: true })).toHaveCount(0);

  await hostContext.close();
  await attendeeContext.close();
});
