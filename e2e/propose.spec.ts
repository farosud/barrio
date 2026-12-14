import { expect, test } from "@playwright/test";
import { joinFaroAndVerify } from "./helpers";

test("a member proposes a casual meetup with no link and it publishes immediately", async ({ page }) => {
  await joinFaroAndVerify(page, "propose-publish");

  await page.goto("/c/faro/propose/form");
  await expect(page.getByRole("heading", { name: "proponé un plan" })).toBeVisible();

  // "crear sin link": ticket 006 acceptance - no link field required or shown.
  await page.getByRole("button", { name: "crear sin link" }).click();
  await expect(page.getByLabel("link del evento")).toHaveCount(0);

  await page.getByLabel("nombre del plan").fill("asado de prueba e2e");
  await page.getByLabel("lugar").fill("cowork centro");
  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "publicar en faro" }).click();

  await expect(page.getByText("publicado en faro")).toBeVisible();
});

test("a member's workshop proposal is sent to review instead of publishing", async ({ page }) => {
  await joinFaroAndVerify(page, "propose-pending");

  await page.goto("/c/faro/propose/form");
  await page.getByRole("button", { name: "crear sin link" }).click();
  await page.getByLabel("nombre del plan").fill("taller de prueba e2e");
  await page.getByRole("button", { name: "taller", exact: true }).click();
  await page.getByLabel("lugar").fill("cowork centro");
  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "enviar a revisión" }).click();

  await expect(page.getByText("enviado a revisión")).toBeVisible();
});

test("an online event requires a valid link before it can be submitted", async ({ page }) => {
  await joinFaroAndVerify(page, "propose-online");

  await page.goto("/c/faro/propose/form");
  await page.getByRole("button", { name: "crear sin link" }).click();
  await page.getByLabel("nombre del plan").fill("llamada de prueba e2e");
  await page.getByRole("button", { name: "llamada grupal" }).click();
  await page.getByRole("button", { name: "online", exact: true }).click();

  await expect(page.getByLabel("link online")).toBeVisible();
  await expect(page.getByLabel("lugar")).toHaveCount(0);

  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await expect(page.getByText("pegá un link válido")).toBeVisible();

  await page.getByLabel("link online").fill("https://meet.example/e2e-demo");
  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await expect(page.getByText("publicado en faro")).toBeVisible();
});

// A 1x1 PNG, enough for the cover picker's type check and the browser to decode.
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("the form is grouped in short sections, shows the day in Spanish with a 24h time, and asks who gets the plan", async ({ page }) => {
  await joinFaroAndVerify(page, "propose-sections");

  await page.goto("/c/faro/propose/form");
  await page.getByRole("button", { name: "crear sin link" }).click();
  for (const section of ["qué", "cuándo", "dónde", "quiénes", "detalles"]) {
    await expect(page.getByRole("heading", { name: section, exact: true })).toBeVisible();
  }

  // The day reads "mar 15 dic" whatever the browser's locale, and the time is a 24h slot (the default evening).
  await expect(page.getByText(/^(lun|mar|mié|jue|vie|sáb|dom) \d{1,2} (ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)$/)).toBeVisible();
  await expect(page.getByLabel("hora", { exact: true })).toHaveValue("20:00");
  await page.getByRole("button", { name: "+ sumar hora de fin" }).click();
  await expect(page.getByLabel("hasta las")).toHaveValue("22:00");

  await page.getByLabel("elegir imagen de portada").setInputFiles({ name: "portada.png", mimeType: "image/png", buffer: PNG_1X1 });
  await expect(page.getByAltText("portada del plan")).toBeVisible();

  await page.getByLabel("nombre del plan").fill("juntada por secciones e2e");
  await page.getByLabel("lugar").fill("plaza independencia");

  // "a quién le llega" has no default: publishing without choosing says so.
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await expect(page.getByText("elegí a quién le llega el plan.")).toBeVisible();

  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await expect(page.getByText("publicado en faro")).toBeVisible();
});

test("a message under a field goes away as soon as the field is edited", async ({ page }) => {
  await joinFaroAndVerify(page, "propose-clear-errors");

  await page.goto("/c/faro/propose/form");
  await page.getByRole("button", { name: "crear sin link" }).click();
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await expect(page.getByText("ponele un nombre al plan")).toBeVisible();
  await expect(page.getByText("contanos el lugar")).toBeVisible();

  await page.getByLabel("nombre del plan").fill("juntada de prueba e2e");
  await expect(page.getByText("ponele un nombre al plan")).toHaveCount(0);
  await page.getByLabel("lugar").fill("cowork centro");
  await expect(page.getByText("contanos el lugar")).toHaveCount(0);
  // What is still missing stays flagged.
  await expect(page.getByText("elegí a quién le llega el plan.")).toBeVisible();
});
