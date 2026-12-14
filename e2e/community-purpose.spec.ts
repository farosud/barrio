import { expect, test } from "@playwright/test";
import { createCommunityDirect, joinFaroAndVerify } from "./helpers";

// The e2e servers have no model credential, so saving the purpose stores the
// text and says the ideas stay general. Writing and dealing the ideas is
// covered by unit tests (lib/suggestions/community-ideas.test.ts) and pgTAP.
test("an admin says what the community is about", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const email = await joinFaroAndVerify(page, "purpose-admin");
  const slug = `e2e-purpose-${Date.now()}`;
  await createCommunityDirect(email, slug, "Foco e2e", "invite_only", "");

  await page.goto(`/c/${slug}/panel/ajustes`);
  const section = page.getByTestId("purpose-settings");
  await expect(section).toBeVisible();
  const text = "hacemos crecer los proyectos de ia y cripto de argentina y acompañamos a emprendedores.";
  await section.getByLabel("qué hacen y qué buscan").fill(text);
  await section.getByRole("button", { name: "guardar" }).click();
  await expect(page.getByText("guardamos el texto. todavía no hay un modelo conectado")).toBeVisible();
  await expect(page.getByTestId("purpose-settings").getByLabel("qué hacen y qué buscan")).toHaveValue(text);
  await expect(page.getByTestId("purpose-ideas")).toHaveCount(0);

  // The deck still works, with the general ideas.
  const deck = await page.request.get(`/api/c/${slug}/suggestions?cursor=0&limit=10`);
  expect(deck.ok()).toBe(true);
  const cards = ((await deck.json()) as { cards: { kind: string }[] }).cards.filter((c) => c.kind === "plan");
  expect(cards.length).toBeGreaterThan(0);

  await page.getByTestId("purpose-settings").getByLabel("qué hacen y qué buscan").fill("");
  await page.getByTestId("purpose-settings").getByRole("button", { name: "guardar" }).click();
  await expect(page.getByText("listo, borramos el texto.")).toBeVisible();

  await context.close();
});
