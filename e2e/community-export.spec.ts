import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { joinFaroAndVerify, promoteToAdmin, promoteToOrganizer } from "./helpers";

// P0 gap (3.5 action matrix, "export data: Admin: Full community export").
// Admin-only CSV downloads from ajustes; organizers never even see the
// links, and the route itself refuses anyone who is not an admin of that
// exact community - checked directly with a plain fetch, not just by
// looking at the UI.
test("an admin sees and downloads the three export csvs; an organizer sees none of it", async ({ browser }) => {
  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  const adminEmail = await joinFaroAndVerify(adminPage, "export-admin");
  await promoteToAdmin(adminEmail, "faro");

  const organizerContext = await browser.newContext();
  const organizerPage = await organizerContext.newPage();
  const organizerEmail = await joinFaroAndVerify(organizerPage, "export-organizer");
  await promoteToOrganizer(organizerEmail, "faro");

  await adminPage.goto("/c/faro/panel/ajustes");
  const exportCard = adminPage.getByTestId("community-export");
  await expect(exportCard).toBeVisible();
  const membersLink = exportCard.getByRole("link", { name: "descargar miembros (.csv)" });
  const attendanceLink = exportCard.getByRole("link", { name: "descargar asistencia (.csv)" });
  const feedbackLink = exportCard.getByRole("link", { name: "descargar feedback (.csv)" });
  await expect(membersLink).toBeVisible();
  await expect(attendanceLink).toBeVisible();
  await expect(feedbackLink).toBeVisible();

  // Actually download each one and check the csv looks right - a header
  // row and a content-disposition attachment, not just a link that exists.
  const [membersDownload] = await Promise.all([adminPage.waitForEvent("download"), membersLink.click()]);
  expect(membersDownload.suggestedFilename()).toMatch(/^barrio-faro-members-\d{4}-\d{2}-\d{2}\.csv$/);
  const membersPath = await membersDownload.path();
  const membersCsv = await readFile(membersPath!, "utf8");
  expect(membersCsv.split("\r\n")[0]).toBe("nombre,email,rol,fecha de ingreso,estado");
  expect(membersCsv).toContain("@example.test");
  // Spanish values and local times, not database values.
  expect(membersCsv).toMatch(/,(miembro|admin|organizador|host de confianza),\d{2}\/\d{2}\/\d{4} \d{2}:\d{2},/);
  expect(membersCsv).not.toMatch(/,(member|trusted_host|organizer),/);
  expect(membersCsv).not.toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:/);

  const [attendanceDownload] = await Promise.all([adminPage.waitForEvent("download"), attendanceLink.click()]);
  expect(attendanceDownload.suggestedFilename()).toMatch(/^barrio-faro-attendance-\d{4}-\d{2}-\d{2}\.csv$/);
  const attendanceCsv = await readFile((await attendanceDownload.path())!, "utf8");
  expect(attendanceCsv).not.toMatch(/,(going|maybe|not_going|waitlist|cancelled),/);
  expect(attendanceCsv).not.toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:/);

  const [feedbackDownload] = await Promise.all([adminPage.waitForEvent("download"), feedbackLink.click()]);
  expect(feedbackDownload.suggestedFilename()).toMatch(/^barrio-faro-feedback-\d{4}-\d{2}-\d{2}\.csv$/);
  const feedbackPath = await feedbackDownload.path();
  const feedbackCsv = await readFile(feedbackPath!, "utf8");
  expect(feedbackCsv.split("\r\n")[0]).toBe("plan,fecha,puntaje,comentario,autor");

  // An organizer gets the regular ajustes screen (read-only, per ticket
  // 023) but no export section at all - canExportCommunity() is admin-only.
  await organizerPage.goto("/c/faro/panel/ajustes");
  await expect(organizerPage.getByTestId("community-export")).toHaveCount(0);
  await expect(organizerPage.getByRole("link", { name: /descargar.*\.csv/ })).toHaveCount(0);

  // Hitting the route directly as an organizer is refused, not just hidden.
  const organizerDirect = await organizerPage.request.get("/c/faro/panel/export/members");
  expect(organizerDirect.status()).toBe(403);

  // A signed-out request is refused too.
  const anonContext = await browser.newContext();
  const anonResponse = await anonContext.request.get("/c/faro/panel/export/members");
  expect(anonResponse.status()).toBe(401);
  await anonContext.close();

  await Promise.all([adminContext.close(), organizerContext.close()]);
});
