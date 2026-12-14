import { expect, test } from "@playwright/test";
import { createPlanByAnotherMember, joinFaroAndVerify } from "./helpers";

/** Ticket 015: the bottom tab bar actually navigates, and "mis planes · próximos" lists upcoming RSVPs. */
test("the bottom tabs navigate between semana, proponer and tu perfil, marking the active one", async ({ page }) => {
  await joinFaroAndVerify(page, "nav-tabs");
  await page.goto("/c/faro");

  const semanaTab = page.getByRole("link", { name: "semana" });
  await expect(semanaTab).toHaveAttribute("aria-current", "page");

  await page.getByRole("link", { name: "proponer" }).click();
  await page.waitForURL(/\/c\/faro\/propose/);
  // Proposing is a focused flow: no tab bar, the publish button is pinned there instead, and the back arrow leads home.
  await expect(page.getByRole("heading", { name: "proponé un plan" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "navegación principal" })).toHaveCount(0);
  await page.getByRole("link", { name: "volver" }).click();
  await page.waitForURL(/\/c\/faro$/);

  await page.getByRole("link", { name: "vos" }).click();
  await page.waitForURL(/\/profile/);
  await expect(page.getByRole("link", { name: "vos" })).toHaveAttribute("aria-current", "page");

  await page.getByRole("link", { name: "semana" }).click();
  await page.waitForURL(/\/c\/faro$/);
});

test("the tab bar has five tabs with proponer centered, no dead explorar slot, and stays on screen while scrolling", async ({ page }) => {
  await joinFaroAndVerify(page, "nav-explorar");
  await page.goto("/c/faro");

  const tabBar = page.getByRole("navigation", { name: "navegación principal" });
  await expect(tabBar.getByRole("link")).toHaveCount(5);
  // Five equal slots: the middle one (proponer) is centered on the screen.
  const proponer = await tabBar.getByRole("link", { name: "proponer" }).boundingBox();
  const viewport = page.viewportSize();
  if (proponer && viewport && viewport.width < 1024) {
    expect(Math.abs(proponer.x + proponer.width / 2 - viewport.width / 2)).toBeLessThanOrEqual(1);
  }
  await tabBar.getByRole("link", { name: "avisos", exact: true }).click();
  await page.waitForURL(/\/avisos$/);
  await page.goto("/c/faro");
  await expect(page.getByText("explorar")).toHaveCount(0);
  await page.mouse.wheel(0, 4000);
  await expect(tabBar).toBeInViewport();
});

test("mis planes próximos lists the plans you host and the ones you RSVP'd, and switches to pasados", async ({ page, browser }) => {
  await joinFaroAndVerify(page, "nav-mis-planes");

  // Nothing hosted or RSVP'd yet.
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

  // Scoped to the event's own link rather than a bare text search: the
  // same title text also appears on the propose confirmation and event
  // detail pages this test already visited in the same browser tab.
  const planLink = (p: typeof page, id: string) => p.locator(`a[href="/c/faro/events/${id}"]:visible`);

  // The plan you host shows up under "los que organizás", not only plans you RSVP'd to.
  await page.getByRole("link", { name: "planes", exact: true }).click();
  await page.waitForURL(/\/planes\/proximos/);
  await expect(page.getByRole("link", { name: "planes", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "los que organizás" })).toBeVisible();
  await expect(planLink(page, eventId)).toBeVisible();
  await expect(planLink(page, eventId).getByText("publicado")).toBeVisible();

  // A plan somebody else hosts, RSVP'd "voy", shows up under "a los que vas" with its status.
  const otherEventId = await createPlanByAnotherMember(browser, "faro", "plan de otra persona e2e");
  await page.goto(`/c/faro/events/${otherEventId}`);
  await page.getByRole("button", { name: "voy" }).click();
  await expect(page.getByText("voy ✓")).toBeVisible();
  await page.goto("/c/faro/planes/proximos");
  await expect(page.getByRole("heading", { name: "a los que vas" })).toBeVisible();
  await expect(planLink(page, otherEventId).getByText("voy", { exact: true })).toBeVisible();

  // The próximos/pasados sub-tab switch (ticket 015) - a Chip link, not part of the bottom tab bar.
  await page.locator('a[href="/c/faro/planes/pasados"]').click();
  await page.waitForURL(/\/planes\/pasados/);
  await expect(page.getByRole("heading", { name: "pasados" })).toBeVisible();
  // Neither plan has happened yet, so neither shows up as a past plan.
  await expect(planLink(page, eventId)).toHaveCount(0);
  await expect(planLink(page, otherEventId)).toHaveCount(0);
  await expect(page.getByText("todavía no fuiste a ningún plan en Faro.")).toBeVisible();
});
