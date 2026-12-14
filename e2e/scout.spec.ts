import { expect, test, type Page } from "@playwright/test";
import { joinFaroAndVerify } from "./helpers";

function ideaCard(page: Page, title: string) {
  return page.locator('[data-slot="card"]').filter({ hasText: title });
}

const IDEA_TITLE = "llamada grupal corta para destrabar lo que estás armando";

test("usar esta idea prefills the form, switches to scout, and the scout preview finds a real match", async ({ page }) => {
  await joinFaroAndVerify(page, "scout-idea");

  await page.goto("/c/faro/propose");
  await expect(page.getByText("planes recomendados para vos")).toBeVisible();

  // Loading the idea switches to "crear sin link" (no "tengo un link" copy),
  // preselects online (this idea's locationType) and prefills the fields.
  await page.getByText("planes recomendados para vos").click();
  await ideaCard(page, IDEA_TITLE).getByRole("button", { name: "usar esta idea" }).click();
  await expect(page.getByText("idea cargada")).toBeVisible();
  await expect(page.getByLabel("nombre del plan")).toHaveValue(IDEA_TITLE);
  await expect(page.getByLabel("link online")).toBeVisible();
  await expect(page.getByLabel("lugar")).toHaveCount(0);

  // The scout audience is preselected and the preview finds the seeded
  // dummy member who shares this idea's related interest ("emprender").
  // "Miembro" alone is not a wait for the preview: getByText is case-insensitive
  // and also matches "miembros" in the audience hint, which is always on screen.
  // Wait for the preview to finish loading, then for the candidate itself.
  await expect(page.getByText("buscando a quién le puede copar...")).toHaveCount(0);
  await expect(page.getByText("Miembro", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("le gusta emprender")).toBeVisible();
  await expect(page.getByText(/invitamos a 1 personas/)).toBeVisible();

  await page.getByLabel("link online").fill("https://meet.example/scout-e2e");
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await expect(page.getByText("publicado en faro")).toBeVisible();

  await page.getByRole("link", { name: "ver mi propuesta" }).click();
  await page.waitForURL(/\/events\//);
  await expect(page.getByText("scout: a quién le llegó")).toBeVisible();
  await expect(page.getByText(/invitamos a 1 personas · 0 van · 0 no van/)).toBeVisible();
});

test("removing a scout candidate lowers the invite count and nothing is sent for them", async ({ page }) => {
  await joinFaroAndVerify(page, "scout-remove");

  await page.goto("/c/faro/propose");
  await page.getByText("planes recomendados para vos").click();
  await ideaCard(page, IDEA_TITLE).getByRole("button", { name: "usar esta idea" }).click();
  await expect(page.getByText(/invitamos a 1 personas/)).toBeVisible();

  await page.getByText("le gusta emprender").click();
  await expect(page.getByText(/invitamos a 0 personas/)).toBeVisible();

  await page.getByLabel("link online").fill("https://meet.example/scout-e2e-remove");
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await expect(page.getByText("publicado en faro")).toBeVisible();

  await page.getByRole("link", { name: "ver mi propuesta" }).click();
  await page.waitForURL(/\/events\//);
  await expect(page.getByText("scout: a quién le llegó")).toBeVisible();
  await expect(page.getByText(/invitamos a 0 personas · 0 van · 0 no van/)).toBeVisible();
});

test("a plan sent to everyone in faro still works exactly as before", async ({ page }) => {
  await joinFaroAndVerify(page, "scout-everyone");

  await page.goto("/c/faro/propose");
  await page.getByRole("button", { name: "crear sin link" }).click();
  await page.getByLabel("nombre del plan").fill("asado para todos e2e scout");
  await page.getByLabel("lugar").fill("plaza independencia");
  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await expect(page.getByText("publicado en faro")).toBeVisible();

  await page.goto("/c/faro");
  await expect(page.getByText("asado para todos e2e scout")).toBeVisible();
});
