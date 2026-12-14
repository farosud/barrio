import { expect, test, type Page } from "@playwright/test";
import { createPublishedGoingEvent, insertNotice, joinFaroAndVerify, promoteToOrganizer } from "./helpers";

// Ticket 021: the in-app inbox at /avisos, the unread badge on the "vos"
// tab and the feed's bell, mark as read (one / all), and the per-type "en
// la app" switch in /profile/notifications.

function notice(page: Page, text: string | RegExp) {
  return page.getByTestId("notice").filter({ hasText: text });
}

test("a member gets a notice, sees the badge, opens the plan from /avisos, marks it read and the badge drops", async ({ page }) => {
  await joinFaroAndVerify(page, "avisos-rsvp");

  // Nothing yet: no badge, plain labels, an empty inbox.
  await page.goto("/c/faro");
  await expect(page.getByRole("link", { name: "avisos", exact: true })).toBeVisible();
  await expect(page.getByTestId("unread-badge")).toHaveCount(0);

  // A real notice from a real producer: RSVPing "voy" writes rsvp_confirmation (set_rsvp).
  await page.goto("/c/faro/propose");
  await page.getByRole("button", { name: "crear sin link" }).click();
  await page.getByLabel("nombre del plan").fill("juntada de avisos e2e");
  await page.getByLabel("lugar").fill("plaza independencia");
  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await page.getByRole("link", { name: "ver mi propuesta" }).click();
  await page.waitForURL(/\/c\/faro\/events\//);
  const eventPath = new URL(page.url()).pathname;

  await page.getByRole("button", { name: "voy" }).click();
  await expect(page.getByText("voy ✓")).toBeVisible();

  // The badge: on the "vos" tab and on the feed's bell.
  await page.goto("/c/faro");
  await expect(page.getByRole("link", { name: "vos, 1 aviso sin leer", exact: true })).toBeVisible();
  await expect(page.getByTestId("unread-badge")).toHaveText("1");

  await page.getByRole("link", { name: "avisos, 1 aviso sin leer", exact: true }).click();
  await page.waitForURL(/\/avisos$/);
  await expect(page.getByRole("heading", { name: "avisos", exact: true })).toBeVisible();
  await expect(page.getByTestId("inbox-unread-summary")).toHaveText("tenés 1 aviso sin leer.");

  const rsvpNotice = notice(page, 'confirmamos tu lugar en "juntada de avisos e2e"');
  await expect(rsvpNotice).toHaveAttribute("data-unread", "true");

  // The notice links to its plan.
  await rsvpNotice.getByRole("link", { name: "ver el plan" }).click();
  await page.waitForURL(new RegExp(`${eventPath}$`));
  await expect(page.getByRole("heading", { name: "juntada de avisos e2e" })).toBeVisible();

  // Opening the plan is a plain link - marking read is its own explicit step.
  await page.goto("/avisos");
  await expect(rsvpNotice).toHaveAttribute("data-unread", "true");
  await rsvpNotice.getByRole("button", { name: "marcar como leído" }).click();

  await expect(page.getByTestId("inbox-unread-summary")).toHaveText("estás al día.");
  await expect(rsvpNotice).toHaveAttribute("data-unread", "false");
  await expect(rsvpNotice.getByRole("button", { name: "marcar como leído" })).toHaveCount(0);
  await expect(page.getByTestId("unread-badge")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "vos", exact: true })).toBeVisible();

  await page.goto("/c/faro");
  await expect(page.getByRole("link", { name: "avisos", exact: true })).toBeVisible();
  await expect(page.getByTestId("bell-badge")).toHaveCount(0);
});

test("marcar todos como leídos clears every unread notice, and a notice whose plan is gone has no link", async ({ page }) => {
  const email = await joinFaroAndVerify(page, "avisos-all");
  const eventId = await createPublishedGoingEvent(email, "faro", "plan con cambios e2e");

  await insertNotice(email, "event_changed", { event_id: eventId, title: "plan con cambios e2e" });
  await insertNotice(email, "reminder_24h", { event_id: eventId });
  // An event id that doesn't exist: the notice still renders, without a link.
  await insertNotice(email, "event_cancelled", {
    event_id: "00000000-0000-4000-8000-000000000021",
    title: "plan borrado e2e",
    note: "se suspendió",
  });

  await page.goto("/avisos");
  await expect(page.getByTestId("inbox-unread-summary")).toHaveText("tenés 3 avisos sin leer.");
  await expect(page.locator('[data-testid="notice"][data-unread="true"]')).toHaveCount(3);
  await expect(page.getByRole("link", { name: "vos, 3 avisos sin leer", exact: true })).toBeVisible();

  await expect(notice(page, '"plan con cambios e2e" cambió').getByRole("link", { name: "ver el plan" })).toHaveAttribute(
    "href",
    `/c/faro/events/${eventId}`,
  );

  const goneNotice = notice(page, 'se canceló "plan borrado e2e"');
  await expect(goneNotice).toContainText("nota de quien organiza: se suspendió");
  await expect(goneNotice.getByRole("link")).toHaveCount(0);

  await page.getByRole("button", { name: "marcar todos como leídos" }).click();

  await expect(page.getByTestId("inbox-unread-summary")).toHaveText("estás al día.");
  await expect(page.locator('[data-testid="notice"][data-unread="true"]')).toHaveCount(0);
  await expect(page.getByTestId("notice")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "marcar todos como leídos" })).toHaveCount(0);
  await expect(page.getByTestId("unread-badge")).toHaveCount(0);
});

test("switching a type off in settings hides it from the inbox and the badge, and back on brings it back", async ({ page }) => {
  const email = await joinFaroAndVerify(page, "avisos-settings");
  const eventId = await createPublishedGoingEvent(email, "faro", "plan de ajustes e2e");

  await insertNotice(email, "event_changed", { event_id: eventId, title: "plan de ajustes e2e" });
  await insertNotice(email, "reminder_24h", { event_id: eventId });

  await page.goto("/avisos");
  await expect(page.getByTestId("inbox-unread-summary")).toHaveText("tenés 2 avisos sin leer.");
  await expect(notice(page, "falta un día para")).toHaveCount(1);

  // /avisos links to the one settings screen, which has both columns.
  await page.getByRole("link", { name: "configurar avisos" }).click();
  await page.waitForURL(/\/profile\/notifications$/);
  await expect(page.getByRole("heading", { name: "configurar avisos" })).toBeVisible();
  await expect(page.getByRole("switch", { name: /recordatorios antes del plan.*por email/, checked: true })).toBeVisible();

  await page.getByRole("switch", { name: /recordatorios antes del plan.*en la app/, checked: true }).click();
  await expect(page.getByRole("switch", { name: /recordatorios antes del plan.*en la app/, checked: false })).toBeVisible();
  // The email switch for the same type did not move.
  await expect(page.getByRole("switch", { name: /recordatorios antes del plan.*por email/, checked: true })).toBeVisible();

  await page.getByRole("link", { name: "ver tus avisos" }).click();
  await page.waitForURL(/\/avisos$/);
  await expect(page.getByTestId("inbox-unread-summary")).toHaveText("tenés 1 aviso sin leer.");
  await expect(notice(page, "falta un día para")).toHaveCount(0);
  await expect(notice(page, '"plan de ajustes e2e" cambió')).toHaveCount(1);
  await expect(page.getByRole("link", { name: "vos, 1 aviso sin leer", exact: true })).toBeVisible();

  // Back on: the notice was only hidden, never deleted.
  await page.goto("/profile/notifications");
  await page.getByRole("switch", { name: /recordatorios antes del plan.*en la app/, checked: false }).click();
  await expect(page.getByRole("switch", { name: /recordatorios antes del plan.*en la app/, checked: true })).toBeVisible();

  await page.goto("/avisos");
  await expect(page.getByTestId("inbox-unread-summary")).toHaveText("tenés 2 avisos sin leer.");
  await expect(notice(page, "falta un día para")).toHaveCount(1);
});

test("the proposer gets a notice when an organizer approves their plan", async ({ browser }) => {
  const proposerContext = await browser.newContext();
  const proposerPage = await proposerContext.newPage();
  await joinFaroAndVerify(proposerPage, "avisos-proposer");

  // Same propose flow as e2e/queue.spec.ts: a member's workshop always needs approval.
  await proposerPage.goto("/c/faro/propose");
  await proposerPage.getByRole("button", { name: "crear sin link" }).click();
  await proposerPage.getByLabel("nombre del plan").fill("taller de avisos e2e");
  await proposerPage.getByRole("button", { name: "taller", exact: true }).click();
  await proposerPage.getByLabel("lugar").fill("cowork centro");
  await proposerPage.getByText("mandar a todos").click();
  await proposerPage.getByRole("button", { name: "enviar a revisión" }).click();
  await expect(proposerPage.getByText("enviado a revisión")).toBeVisible();

  const organizerContext = await browser.newContext();
  const organizerPage = await organizerContext.newPage();
  const organizerEmail = await joinFaroAndVerify(organizerPage, "avisos-organizer");
  await promoteToOrganizer(organizerEmail, "faro");

  await organizerPage.goto("/c/faro/queue");
  await organizerPage
    .locator('[data-slot="card"]')
    .filter({ hasText: "taller de avisos e2e" })
    .getByRole("button", { name: "aprobar" })
    .click();
  await organizerPage.waitForURL(/\/queue\?decided=1/);

  await proposerPage.goto("/avisos");
  const approved = notice(proposerPage, 'aprobaron tu plan "taller de avisos e2e"');
  await expect(approved).toHaveAttribute("data-unread", "true");
  await expect(approved).toContainText("ya está publicado.");
  await expect(proposerPage.getByRole("link", { name: "vos, 1 aviso sin leer", exact: true })).toBeVisible();

  await approved.getByRole("link", { name: "ver el plan" }).click();
  await proposerPage.waitForURL(/\/c\/faro\/events\//);
  await expect(proposerPage.getByRole("heading", { name: "taller de avisos e2e" })).toBeVisible();

  await proposerContext.close();
  await organizerContext.close();
});
