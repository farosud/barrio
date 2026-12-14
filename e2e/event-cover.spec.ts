import { expect, test } from "@playwright/test";
import { joinFaroAndVerify } from "./helpers";

// A 1x1 PNG, enough for the bucket's type check and the browser to decode.
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("a host uploads, sees and removes an event cover", async ({ page }) => {
  await joinFaroAndVerify(page, "cover-host");

  await page.goto("/c/faro/propose/form");
  await page.getByRole("button", { name: "crear sin link" }).click();
  const title = `asado con portada e2e ${Date.now()}`;
  await page.getByLabel("nombre del plan").fill(title);
  await page.getByLabel("lugar").fill("plaza independencia");
  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await expect(page.getByText("publicado en faro")).toBeVisible();
  await page.getByRole("link", { name: "ver mi propuesta" }).click();
  await page.waitForURL(/\/events\//);
  await expect(page.getByTestId("plan-hero").locator("img")).toHaveCount(0);

  await page.getByRole("link", { name: "editar plan" }).click();
  await page.waitForURL(/\/edit$/);
  await expect(page.getByText("este plan todavía no tiene portada.")).toBeVisible();

  // The wrong type is refused in the browser, nothing is uploaded.
  await page.getByLabel("elegir imagen de portada").setInputFiles({ name: "x.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") });
  await expect(page.locator("#portada").getByRole("alert")).toContainText("JPG, PNG o WebP");
  await expect(page.getByText("este plan todavía no tiene portada.")).toBeVisible();

  await page.getByLabel("elegir imagen de portada").setInputFiles({ name: "portada.png", mimeType: "image/png", buffer: PNG_1X1 });
  await expect(page.getByText("listo, la portada quedó.")).toBeVisible();
  await expect(page.getByAltText("portada actual del plan")).toBeVisible();

  // The detail page now shows it, through a signed URL from the private bucket.
  await page.goto(page.url().replace(/\/edit$/, ""));
  const cover = page.getByTestId("plan-hero").locator("img");
  await expect(cover).toHaveCount(1);
  expect(await cover.getAttribute("src")).toContain("/storage/v1/object/sign/event-covers/");

  await page.getByRole("link", { name: "editar plan" }).click();
  await page.waitForURL(/\/edit$/);
  await page.getByRole("button", { name: "sacar portada" }).click();
  await expect(page.getByText("listo, sacaste la portada.")).toBeVisible();
  await expect(page.getByText("este plan todavía no tiene portada.")).toBeVisible();
});
