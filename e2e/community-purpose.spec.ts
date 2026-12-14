import { expect, test } from "@playwright/test";
import { createCommunityDirect, joinFaroAndVerify } from "./helpers";

test("an admin says what the community is about and the proponer ideas follow it", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const email = await joinFaroAndVerify(page, "purpose-admin");
  const slug = `e2e-purpose-${Date.now()}`;
  await createCommunityDirect(email, slug, "Foco e2e", "invite_only", "");

  // No purpose yet: the general deck, with no focus reason on any card.
  const before = await page.request.get(`/api/c/${slug}/suggestions?cursor=0&limit=30`);
  expect(before.ok()).toBe(true);
  const generalCards = ((await before.json()) as { cards: { kind: string; why?: string }[] }).cards.filter((c) => c.kind === "plan");
  expect(generalCards.length).toBeGreaterThan(0);
  expect(generalCards.some((c) => c.why?.startsWith("va con el foco de"))).toBe(false);

  await page.goto(`/c/${slug}/panel/ajustes`);
  const section = page.getByTestId("purpose-settings");
  await expect(section).toBeVisible();
  await section.getByLabel("qué hacen y qué buscan").fill("hacemos crecer los proyectos de ia y cripto de argentina y acompañamos a emprendedores.");
  await section.getByRole("button", { name: "guardar" }).click();
  await expect(page.getByText("listo, guardamos de qué va la comunidad.")).toBeVisible();

  const focus = page.getByTestId("purpose-focus");
  await expect(focus.getByText("ia", { exact: true })).toBeVisible();
  await expect(focus.getByText("cripto", { exact: true })).toBeVisible();
  await expect(focus.getByText("emprender", { exact: true })).toBeVisible();

  // Now every idea is about the focus, and cards without a personal reason say so.
  const after = await page.request.get(`/api/c/${slug}/suggestions?cursor=0&limit=30`);
  expect(after.ok()).toBe(true);
  const focusedCards = ((await after.json()) as { cards: { kind: string; why?: string; title?: string }[] }).cards.filter((c) => c.kind === "plan");
  expect(focusedCards.length).toBeGreaterThan(0);
  expect(focusedCards.some((c) => c.why?.startsWith("va con el foco de"))).toBe(true);
  expect(focusedCards.some((c) => /trote|caminata|juegos de mesa/.test(c.title ?? ""))).toBe(false);

  // A text with no known theme keeps the general deck and says so.
  await page.getByTestId("purpose-settings").getByLabel("qué hacen y qué buscan").fill("somos vecinos del mismo edificio.");
  await page.getByTestId("purpose-settings").getByRole("button", { name: "guardar" }).click();
  await expect(page.getByTestId("purpose-no-focus")).toBeVisible();

  await context.close();
});
