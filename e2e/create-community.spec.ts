import { expect, test } from "@playwright/test";
import { joinFaroAndVerify } from "./helpers";

// Ticket 017: sign up, verify, open "crear" from the switcher, walk the
// 5-step wizard (including a live duplicate-slug refusal on "faro", the
// real seeded community), create, see the done screen with an invite
// link, open the new community as its admin, and check the switcher
// lists it. A random suffix keeps the slug unique across reruns.
test("a verified member creates a community in 5 steps and becomes its admin", async ({ page }) => {
  await joinFaroAndVerify(page, "create-community");

  await page.goto("/c/faro");
  // The switcher is a bottom sheet (mockup 08) opened from the community pill.
  await page.getByRole("button", { name: /cambiar de comunidad/ }).click();
  await page.getByRole("link", { name: "crear comunidad" }).click();
  await expect(page).toHaveURL(/\/comunidades\/nueva/);

  // Step 1: nombre y link - "faro" is refused live (the real seeded community).
  await page.getByLabel("nombre de tu comunidad").fill("Faro");
  await expect(page.getByText("ese link ya está en uso, probá otro.")).toBeVisible();

  const uniqueId = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  const communityName = `comunidad e2e ${uniqueId}`;
  await page.getByLabel("nombre de tu comunidad").fill(communityName);
  await expect(page.getByText("disponible")).toBeVisible();

  await page.getByRole("button", { name: "seguir" }).click();

  // Step 2: portada y color.
  await expect(page.getByRole("heading", { name: "portada y color" })).toBeVisible();
  await page.getByRole("button", { name: "océano" }).click();
  await page.getByRole("button", { name: "seguir" }).click();

  // Step 3: ¿quién puede entrar? (mockup 12).
  await expect(page.getByRole("heading", { name: "¿quién puede entrar?" })).toBeVisible();
  await expect(page.getByText("lo podés cambiar después.")).toBeVisible();
  await expect(page.getByText("cualquiera la encuentra y se suma")).toBeVisible();
  await expect(page.getByText("la ven todos, vos aprobás quién entra")).toBeVisible();
  await expect(page.getByText("entran con link o código. ideal para arrancar por olas")).toBeVisible();
  await page.getByRole("button", { name: "seguir" }).click();

  // Step 4: primeros organizadores - generate 2 organizer invite links.
  await expect(page.getByRole("heading", { name: "¿quién te ayuda a organizar?" })).toBeVisible();
  await page.getByRole("button", { name: "2", exact: true }).click();
  await page.getByRole("button", { name: "seguir" }).click();

  // Step 5: reglas y código de conducta - keep the prefilled template.
  await expect(page.getByRole("heading", { name: "reglas y código de conducta" })).toBeVisible();
  await expect(page.getByLabel("reglas")).not.toBeEmpty();
  await page.getByRole("button", { name: "crear comunidad" }).click();

  // Done screen.
  await expect(page.getByText("listo, tu comunidad está creada")).toBeVisible();
  await expect(page.getByText("invitación para miembros")).toBeVisible();
  await expect(page.getByText("invitaciones para organizadores")).toBeVisible();
  await expect(page.getByRole("button", { name: "copiar link" })).toHaveCount(3); // 1 member + 2 organizer

  await page.getByRole("link", { name: "ver mi comunidad" }).click();
  await expect(page.getByRole("heading", { name: `esta semana en ${communityName.toLowerCase()}` })).toBeVisible();

  // The switcher now lists the new community alongside faro.
  await page.getByRole("button", { name: /cambiar de comunidad/ }).click();
  await expect(page.getByRole("link", { name: communityName })).toBeVisible();
});
