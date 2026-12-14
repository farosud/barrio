import { expect, test } from "@playwright/test";
import { addPlatformStaff, joinFaroAndVerify, setDisplayName } from "./helpers";

test("a non-staff logged-in member hitting /admin gets a 404", async ({ page }) => {
  await joinFaroAndVerify(page, "admin-outsider");

  await page.goto("/admin");
  await expect(page.getByText("no encontramos esa página")).toBeVisible();
});

test("platform staff can open /admin and suspend a member", async ({ browser }) => {
  // The target: a plain Faro member with a unique, findable display name.
  const targetContext = await browser.newContext();
  const targetPage = await targetContext.newPage();
  const targetEmail = await joinFaroAndVerify(targetPage, "admin-target");
  const targetName = `persona admin e2e ${Date.now()}`;
  await setDisplayName(targetEmail, targetName);

  // The staff member: a plain Faro member too - platform_staff is the only
  // thing that makes them staff, granted directly in the database (there
  // is no browser path to it, by design).
  const staffContext = await browser.newContext();
  const staffPage = await staffContext.newPage();
  const staffEmail = await joinFaroAndVerify(staffPage, "admin-staff");
  await addPlatformStaff(staffEmail);

  await staffPage.goto("/admin");
  await expect(staffPage.getByRole("heading", { name: "panel de administración" })).toBeVisible();
  await expect(staffPage.getByRole("link", { name: "Faro", exact: true })).toBeVisible();

  await staffPage.getByLabel("nombre").fill(targetName);
  await staffPage.getByRole("button", { name: "buscar" }).click();
  await staffPage.waitForURL(/[?&]q=/);

  const targetRow = staffPage.getByTestId("admin-user-row").filter({ hasText: targetName });
  await expect(targetRow).toBeVisible();
  await targetRow.getByText("suspender persona…").click();
  await targetRow.getByLabel("motivo").fill("reportes repetidos de otros miembros");
  await targetRow.getByRole("button", { name: "suspender persona" }).click();

  await staffPage.waitForURL(/[?&]ok=user_suspended/);
  await expect(staffPage.getByText("listo, suspendimos a esa persona.")).toBeVisible();
  const suspendedRow = staffPage.getByTestId("admin-user-row").filter({ hasText: targetName });
  await expect(suspendedRow.getByText("suspendida", { exact: true })).toBeVisible();

  // The suspension took effect immediately for the target's own session.
  await targetPage.goto("/");
  await expect(targetPage.getByRole("heading", { name: "tu cuenta está suspendida" })).toBeVisible();
});
