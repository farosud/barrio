import { expect, test } from "@playwright/test";
import { joinFaroAndVerify } from "./helpers";

/** Ticket 015: the bottom tab bar actually navigates, and "mis planes · próximos" lists upcoming RSVPs. */
test("the bottom tabs navigate between semana, proponer and tu perfil, marking the active one", async ({ page }) => {
  await joinFaroAndVerify(page, "nav-tabs");
  await page.goto("/c/faro");

  const semanaTab = page.getByRole("link", { name: "semana" });
  await expect(semanaTab).toHaveAttribute("aria-current", "page");

  await page.getByRole("link", { name: "proponer" }).click();
  await page.waitForURL(/\/c\/faro\/propose/);
  await expect(page.getByRole("link", { name: "proponer" })).toHaveAttribute("aria-current", "page");
  await expect(semanaTab).not.toHaveAttribute("aria-current");

  await page.getByRole("link", { name: "vos" }).click();
  await page.waitForURL(/\/profile/);
  await expect(page.getByRole("link", { name: "vos" })).toHaveAttribute("aria-current", "page");

  await page.getByRole("link", { name: "semana" }).click();
  await page.waitForURL(/\/c\/faro$/);
});

test("the tab bar has four tabs, no dead explorar slot, and stays on screen while scrolling", async ({ page }) => {
  await joinFaroAndVerify(page, "nav-explorar");
  await page.goto("/c/faro");

  const tabBar = page.getByRole("navigation", { name: "navegación principal" });
  await expect(tabBar.getByRole("link")).toHaveCount(4);
  await expect(page.getByText("explorar")).toHaveCount(0);
  await page.mouse.wheel(0, 4000);
  await expect(tabBar).toBeInViewport();
});

test("mis planes próximos lists an RSVP'd plan with its status, and switches to pasados", async ({ page }) => {
  await joinFaroAndVerify(page, "nav-mis-planes");

  // Nothing RSVP'd yet.
  await page.goto("/c/faro/planes/proximos");
  await expect(page.getByText("todavía no te anotaste a ningún plan.")).toBeVisible();

  await page.getByRole("link", { name: "mirá los planes de esta semana" }).click();
  await page.waitForURL(/\/c\/faro$/);

  await page.goto("/c/faro/propose");
  await page.getByRole("button", { name: "crear sin link" }).click();
  await page.getByLabel("nombre del plan").fill("juntada de navegación e2e");
  await page.getByLabel("lugar").fill("plaza independencia");
  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await page.getByRole("link", { name: "ver mi propuesta" }).click();
  await page.waitForURL(/\/c\/faro\/events\//);

  const eventId = new URL(page.url()).pathname.split("/").pop();
  if (!eventId) throw new Error("could not read the new event id from the URL");

  await page.getByRole("button", { name: "voy" }).click();
  await expect(page.getByText("voy ✓")).toBeVisible();

  // Scoped to the event's own link rather than a bare text search: the
  // same title text also appears on the propose confirmation and event
  // detail pages this test already visited in the same browser tab.
  const planLink = (p: typeof page) => p.locator(`a[href="/c/faro/events/${eventId}"]:visible`);

  await page.getByRole("link", { name: "planes", exact: true }).click();
  await page.waitForURL(/\/planes\/proximos/);
  await expect(page.getByRole("link", { name: "planes", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(planLink(page)).toBeVisible();
  await expect(planLink(page).getByText("voy", { exact: true })).toBeVisible();

  // The próximos/pasados sub-tab switch (ticket 015) - a segmented control link, not part of the bottom tab bar.
  await page.locator('a[href="/c/faro/planes/pasados"]').click();
  await page.waitForURL(/\/planes\/pasados/);
  await expect(page.getByRole("heading", { name: "pasados" })).toBeVisible();
  // The plan hasn't happened yet, so it doesn't show up as a past plan.
  await expect(planLink(page)).toHaveCount(0);
  await expect(page.getByText("todavía no fuiste a ningún plan en Faro.")).toBeVisible();
});
