import { expect, test } from "@playwright/test";
import { joinFaroAndVerify } from "./helpers";

// A weekly series: every date's plan page lists the series, and "cancelar toda la serie" cancels the dates that are left.
test("a host sees the series on a date's plan page and cancels the whole series", async ({ page }) => {
  await joinFaroAndVerify(page, "series-host");

  await page.goto("/c/faro/propose/form");
  await page.getByRole("button", { name: "crear sin link" }).click();
  await page.getByLabel("nombre del plan").fill("running semanal e2e");
  await page.getByLabel("lugar").fill("parque central");
  await page.getByRole("switch", { name: "repetir semanal" }).click();
  await page.getByText("mandar a todos").click();
  await page.getByRole("button", { name: "publicar en faro" }).click();
  await expect(page.getByText("se crearon 8 fechas semanales")).toBeVisible();

  await page.getByRole("link", { name: "ver mi propuesta" }).click();
  await page.waitForURL(/\/events\//);
  // Editing one date does not touch the others, and the form says so.
  const planUrl = page.url();
  await page.goto(planUrl + "/edit");
  await expect(page.getByText("los cambios valen solo para esta fecha")).toBeVisible();
  await page.goto(planUrl);

  const series = page.getByTestId("series");
  await expect(series.getByText("serie semanal · 8 fechas")).toBeVisible();
  // Closed at first so "tu plan" is not pushed down the page; the summary row opens the list of dates.
  await expect(series.getByText("esta fecha")).toBeHidden();
  await series.getByText("serie semanal · 8 fechas").click();
  await expect(series.getByText("esta fecha")).toBeVisible();

  await series.getByText("cancelar toda la serie", { exact: true }).click();
  await series.getByRole("button", { name: "sí, cancelar toda la serie" }).click();
  await expect(page.getByText("cancelaste 8 fechas de la serie.")).toBeVisible();
  await expect(series.getByText("cancelado")).toHaveCount(8);
});
