import { expect, test, type Page } from "@playwright/test";
import { fetchVerificationCode, uniqueEmail } from "./helpers";

// FARO-DEMO-VALID is the seed's always-valid invite code (supabase/seed.sql) -
// unlimited uses, no expiry, safe to redeem repeatedly from e2e tests.
async function joinFaroAndVerify(page: Page, label: string): Promise<string> {
  const email = uniqueEmail(label);

  await page.goto("/sign-up?invite=FARO-DEMO-VALID");
  await page.getByLabel("email").fill(email);
  await page.getByLabel("contraseña").fill("testpassword123");
  await page.getByRole("checkbox", { name: "confirmo que tengo 18 años o más." }).check();
  await page.getByRole("button", { name: "crear cuenta" }).click();

  await page.waitForURL(/\/verify/);
  const code = await fetchVerificationCode(email);
  await page.getByLabel("código de 6 dígitos").fill(code);
  await page.getByRole("button", { name: "confirmar" }).click();

  await page.waitForURL(/\/onboarding/);
  return email;
}

test("a member proposes a casual meetup with no link and it publishes immediately", async ({ page }) => {
  await joinFaroAndVerify(page, "propose-publish");

  await page.goto("/c/faro/propose");
  await expect(page.getByRole("heading", { name: "proponé un plan" })).toBeVisible();

  // "crear sin link": ticket 006 acceptance - no link field required or shown.
  await page.getByRole("button", { name: "crear sin link" }).click();
  await expect(page.getByText("plan sin link")).toBeVisible();

  await page.getByLabel("nombre del plan").fill("asado de prueba e2e");
  await page.getByLabel("lugar").fill("cowork centro");
  await page.getByRole("button", { name: "publicar en faro" }).click();

  await expect(page.getByText("publicado en faro")).toBeVisible();
});

test("a member's workshop proposal is sent to review instead of publishing", async ({ page }) => {
  await joinFaroAndVerify(page, "propose-pending");

  await page.goto("/c/faro/propose");
  await page.getByRole("button", { name: "crear sin link" }).click();
  await page.getByLabel("nombre del plan").fill("taller de prueba e2e");
  await page.getByRole("button", { name: "taller", exact: true }).click();
  await page.getByLabel("lugar").fill("cowork centro");
  await page.getByRole("button", { name: "enviar a revisión" }).click();

  await expect(page.getByText("enviado a revisión")).toBeVisible();
});

test("an online event requires a valid link before it can be submitted", async ({ page }) => {
  await joinFaroAndVerify(page, "propose-online");

  await page.goto("/c/faro/propose");
  await page.getByRole("button", { name: "crear sin link" }).click();
  await page.getByLabel("nombre del plan").fill("llamada de prueba e2e");
  await page.getByRole("button", { name: "llamada grupal" }).click();
  await page.getByRole("button", { name: "online", exact: true }).click();

  await expect(page.getByLabel("link online")).toBeVisible();
  await expect(page.getByLabel("lugar")).toHaveCount(0);

  await page.getByRole("button", { name: "publicar en faro" }).click();
  await expect(page.getByText("pegá un link válido")).toBeVisible();

  await page.getByLabel("link online").fill("https://meet.example/e2e-demo");
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await expect(page.getByText("publicado en faro")).toBeVisible();
});
