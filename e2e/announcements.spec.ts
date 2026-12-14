import { expect, test, type Page } from "@playwright/test";
import { joinFaroAndVerify, setDisplayName } from "./helpers";

// Ticket 025: a host sends an announcement to the guests of their plan; a
// going guest sees it on the event page and in /avisos; a member who does
// not manage the plan gets no compose form.

/** Proposes a casual meetup (always publishes immediately, per spec 3.5) and returns its event detail URL. */
async function proposeCasualMeetup(page: Page, title: string): Promise<string> {
  await page.goto("/c/faro/propose/form");
  await page.getByRole("button", { name: "crear sin link" }).click();
  await page.getByLabel("nombre del plan").fill(title);
  await page.getByLabel("lugar").fill("club de barrio");
  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "publicar en faro" }).click();

  await expect(page.getByText("publicado en faro")).toBeVisible();
  await page.getByRole("link", { name: "ver mi propuesta" }).click();
  await page.waitForURL(/\/c\/faro\/events\/.+/);
  return page.url();
}

test("a host announces, and a going guest sees it on the event page and in /avisos", async ({ browser }) => {
  const hostContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  const hostEmail = await joinFaroAndVerify(hostPage, "aviso-host");
  await setDisplayName(hostEmail, "Anfitriona E2E");
  const eventUrl = await proposeCasualMeetup(hostPage, "asado e2e con avisos");
  const eventPath = new URL(eventUrl).pathname;

  const guestContext = await browser.newContext();
  const guestPage = await guestContext.newPage();
  await joinFaroAndVerify(guestPage, "aviso-guest");

  await guestPage.goto(eventUrl);
  await guestPage.getByRole("button", { name: "voy" }).click();
  await expect(guestPage.getByText("tu respuesta: voy")).toBeVisible();

  // Nothing announced yet: the guest has no announcements block and no form.
  await guestPage.reload();
  await expect(guestPage.getByTestId("announcement")).toHaveCount(0);
  await expect(guestPage.getByText("avisar a los invitados")).toHaveCount(0);

  // The host writes the announcement.
  await hostPage.goto(eventUrl);
  await hostPage.getByText("avisar a los invitados").click();
  const form = hostPage.getByTestId("announcement-form");
  await expect(form.getByTestId("announcement-remaining")).toHaveText(
    "te quedan 3 avisos para este plan en las próximas 24 horas.",
  );
  await expect(form.getByRole("button", { name: "mandar aviso" })).toBeDisabled();

  // Over the limit: the counter says so and the button stays disabled.
  await form.getByLabel("aviso para quienes van o quizás van").fill("a".repeat(501));
  await expect(form.getByTestId("announcement-counter")).toContainText("501 / 500");
  await expect(form.getByRole("button", { name: "mandar aviso" })).toBeDisabled();

  const text = "cambiamos de parrilla <b>e2e</b>: nos vemos en la entrada norte.";
  await form.getByLabel("aviso para quienes van o quizás van").fill(text);
  await expect(form.getByTestId("announcement-counter")).toContainText(`${text.length} / 500`);
  await form.getByRole("button", { name: "mandar aviso" }).click();

  await expect(form.getByText("listo, le avisamos a 1 persona.")).toBeVisible();
  await expect(form.getByTestId("announcement-remaining")).toHaveText(
    "te quedan 2 avisos para este plan en las próximas 24 horas.",
  );
  // The host sees it in the plan's list, as plain text (the markup is shown, not interpreted).
  const hostAnnouncement = hostPage.getByTestId("announcement").filter({ hasText: text });
  await expect(hostAnnouncement).toHaveCount(1);
  await expect(hostAnnouncement).toContainText("Anfitriona");
  await expect(hostPage.getByTestId("announcements").locator("b")).toHaveCount(0);

  // The guest: on the event page...
  await guestPage.goto(eventUrl);
  const guestAnnouncement = guestPage.getByTestId("announcement").filter({ hasText: text });
  await expect(guestAnnouncement).toHaveCount(1);
  await expect(guestAnnouncement).toContainText("Anfitriona");
  await expect(guestPage.getByText("avisar a los invitados")).toHaveCount(0);
  await expect(guestPage.getByTestId("announcement-form")).toHaveCount(0);

  // ...and in /avisos, linking back to the plan.
  await guestPage.goto("/avisos");
  const notice = guestPage.getByTestId("notice").filter({ hasText: 'aviso de quien organiza "asado e2e con avisos"' });
  await expect(notice).toHaveAttribute("data-unread", "true");
  await expect(notice).toContainText(text);
  await expect(notice.getByRole("link", { name: "ver el plan" })).toHaveAttribute("href", eventPath);

  // The host does not get a notice for their own announcement.
  await hostPage.goto("/avisos");
  await expect(hostPage.getByTestId("notice").filter({ hasText: "aviso de quien organiza" })).toHaveCount(0);

  // The per-type switch hides it from the guest's inbox.
  await guestPage.goto("/profile/notifications");
  await guestPage.getByRole("switch", { name: /avisos de quien organiza un plan.*en la app/, checked: true }).click();
  await expect(
    guestPage.getByRole("switch", { name: /avisos de quien organiza un plan.*en la app/, checked: false }),
  ).toBeVisible();
  await expect(guestPage.getByTestId("notification-setting-announcement")).toContainText("sin email para este aviso");
  await guestPage.goto("/avisos");
  await expect(guestPage.getByTestId("notice").filter({ hasText: "aviso de quien organiza" })).toHaveCount(0);

  await hostContext.close();
  await guestContext.close();
});

test("'mandar un aviso' in tu plan opens the compose form", async ({ page }) => {
  await joinFaroAndVerify(page, "aviso-jump-host");
  const eventUrl = await proposeCasualMeetup(page, "asado e2e salto al aviso");

  await page.goto(eventUrl);
  const textbox = page.getByLabel("aviso para quienes van o quizás van");
  await expect(textbox).toBeHidden();
  await page.getByRole("link", { name: "mandar un aviso" }).click();
  await expect(textbox).toBeVisible();
  await expect(textbox).toBeFocused();
});

test("a member who does not manage the plan sees no compose form and no announcements", async ({ browser }) => {
  const hostContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  await joinFaroAndVerify(hostPage, "aviso-host2");
  const eventUrl = await proposeCasualMeetup(hostPage, "asado e2e sin form");

  await hostPage.goto(eventUrl);
  await hostPage.getByText("avisar a los invitados").click();
  await hostPage.getByLabel("aviso para quienes van o quizás van").fill("solo para quienes van.");
  await hostPage.getByRole("button", { name: "mandar aviso" }).click();
  // Nobody has RSVP'd yet: it is published on the plan and nobody is notified.
  await expect(hostPage.getByText("todavía no hay invitados para avisarles")).toBeVisible();

  const memberContext = await browser.newContext();
  const memberPage = await memberContext.newPage();
  await joinFaroAndVerify(memberPage, "aviso-member");

  // A plain member with no RSVP: no form, and the announcement is not theirs to read.
  await memberPage.goto(eventUrl);
  await expect(memberPage.getByRole("heading", { name: "asado e2e sin form" })).toBeVisible();
  await expect(memberPage.getByText("avisar a los invitados")).toHaveCount(0);
  await expect(memberPage.getByTestId("announcement-form")).toHaveCount(0);
  await expect(memberPage.getByTestId("announcement")).toHaveCount(0);

  // Once they say "quizás" they read the plan's announcements - still no form.
  await memberPage.getByRole("button", { name: "quizás" }).click();
  await expect(memberPage.getByText("tu respuesta: quizás")).toBeVisible();
  await memberPage.reload();
  await expect(memberPage.getByTestId("announcement").filter({ hasText: "solo para quienes van." })).toHaveCount(1);
  await expect(memberPage.getByTestId("announcement-form")).toHaveCount(0);

  await hostContext.close();
  await memberContext.close();
});
