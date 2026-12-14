import { expect, test } from "@playwright/test";
import { createCommunityDirect, joinFaroAndVerify } from "./helpers";

function uniqueSlug(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
}

// Ticket 018: an admin schedules a wave and gives it a link; the link does not
// work yet and a person asks to be told; opening the wave tells them in the
// app (/avisos), the link starts working and they join; closing it stops the
// link. Unique slugs keep reruns independent.
test("an admin schedules a wave, opens it, and the person waiting is told and joins", async ({ browser }) => {
  const slug = uniqueSlug("wv");
  const name = `comunidad olas ${slug}`;
  const waveName = `tanda ${slug}`;

  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  const adminEmail = await joinFaroAndVerify(adminPage, "wv-admin");
  await createCommunityDirect(adminEmail, slug, name, "invite_only", "respeto siempre");

  // The admin schedules a wave and makes a link for it.
  await adminPage.goto(`/c/${slug}/tandas`);
  await expect(adminPage.getByRole("heading", { name: "tandas", exact: true })).toBeVisible();
  await adminPage.getByLabel("nombre de la tanda").fill(waveName);
  await adminPage.getByLabel("etiqueta del grupo").fill("Founders");
  await adminPage.getByLabel("tamaño (cuánta gente entra)").fill("50");
  await adminPage.getByLabel("día de apertura (dd/mm)").fill("15/01/2030");
  await adminPage.getByLabel("hora de apertura (hh:mm, 24 h)").fill("10:00");
  await adminPage.getByRole("button", { name: "crear tanda" }).click();
  await expect(adminPage.getByText("listo, creamos la tanda.")).toBeVisible();

  const card = adminPage.getByTestId(`wave-${waveName}`);
  await expect(card).toContainText("programada");
  await expect(card).toContainText("etiqueta founders");
  await card.getByRole("button", { name: "generar link para esta tanda" }).click();
  await expect(adminPage.getByText("listo, generamos un link para la tanda.")).toBeVisible();
  const code = (await adminPage.getByTestId(`wave-${waveName}`).locator("p.font-mono").first().innerText()).trim();
  expect(code).toMatch(/^[A-Z0-9]{10}$/);

  // A signed-in person opens the link: the wave has not opened, so they ask to be told.
  const personContext = await browser.newContext();
  const personPage = await personContext.newPage();
  await joinFaroAndVerify(personPage, "wv-person");
  await personPage.goto(`/invite/${code}`);
  await expect(personPage.getByText("todavía no abrió")).toBeVisible();
  await expect(personPage.getByRole("button", { name: "sumarme" })).toHaveCount(0);
  await personPage.getByRole("button", { name: "avisarme cuando abra" }).click();
  await expect(personPage.getByText("listo, te avisamos acá cuando abra.")).toBeVisible();

  // The admin opens the wave in one action.
  await adminPage.goto(`/c/${slug}/tandas`);
  await adminPage.getByTestId(`wave-${waveName}`).getByRole("button", { name: "abrir ahora" }).click();
  await expect(adminPage.getByText("listo, la tanda está abierta y avisamos a quienes estaban esperando.")).toBeVisible();
  await expect(adminPage.getByTestId(`wave-${waveName}`)).toContainText("abierta");

  // The person is told in the inbox and follows the link in.
  await personPage.goto("/avisos");
  await expect(personPage.getByText(`ya entrás a "${name}"`)).toBeVisible();
  await personPage.locator(`a[href="/invite/${code}"]:visible`).first().click();
  await personPage.waitForURL(new RegExp(`/invite/${code}`));
  await personPage.getByRole("button", { name: "sumarme" }).click();
  await expect(personPage).toHaveURL(new RegExp(`/c/${slug}`));
  await expect(personPage.getByRole("heading", { name: `esta semana en ${name.toLowerCase()}` })).toBeVisible();

  // The wave counts them.
  await adminPage.goto(`/c/${slug}/tandas`);
  await expect(adminPage.getByTestId(`wave-${waveName}`)).toContainText("entraron 1 de 50");

  // Closing stops the link for anyone new.
  await adminPage.getByTestId(`wave-${waveName}`).getByRole("button", { name: "cerrar tanda" }).click();
  await expect(adminPage.getByText("listo, cerramos la tanda.")).toBeVisible();
  const visitorContext = await browser.newContext();
  const visitorPage = await visitorContext.newPage();
  await visitorPage.goto(`/invite/${code}`);
  await expect(visitorPage.getByText("esta tanda ya se cerró")).toBeVisible();
});

// A non-admin sees why the page is not for them, not the controls.
test("a member who is not an admin does not get the waves controls", async ({ browser }) => {
  const slug = uniqueSlug("wv-na");
  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  const adminEmail = await joinFaroAndVerify(adminPage, "wvna-admin");
  await createCommunityDirect(adminEmail, slug, `comunidad sin olas ${slug}`, "public", "respeto");

  const memberContext = await browser.newContext();
  const memberPage = await memberContext.newPage();
  await joinFaroAndVerify(memberPage, "wvna-member");
  await memberPage.goto(`/c/${slug}/unirme`);
  await memberPage.getByRole("button", { name: "sumarme" }).click();
  // The unirme page's own URL also starts with /c/<slug>, so wait for the feed itself.
  await expect(memberPage.getByRole("heading", { name: `esta semana en comunidad sin olas ${slug}` })).toBeVisible();

  await memberPage.goto(`/c/${slug}/tandas`);
  await expect(memberPage.getByText("las tandas son solo para admins")).toBeVisible();
  await expect(memberPage.getByRole("button", { name: "crear tanda" })).toHaveCount(0);
});
