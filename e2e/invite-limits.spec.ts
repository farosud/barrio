import { expect, test } from "@playwright/test";
import { createCommunityDirect, createDirectInvite, joinFaroAndVerify, seedMonthlyInviteJoins, signUpWithInviteCode } from "./helpers";

// P0 gap: invite limits per month (spec 3.5's "full action matrix", row
// "invite people"). member: 5 joins/month through their own links; the
// invites page shows "te quedan N invitaciones este mes" and redemption of
// a capped link is refused with a message that doesn't blame the invitee.
// Faro ships with invite_limits_enabled = false (supabase/seed.sql), so
// these specs create their own community - the default (on).

test("the remaining invite counter shows and decrements as people join through a member's own link", async ({ browser }) => {
  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  const adminEmail = await joinFaroAndVerify(adminPage, "invlim-admin");
  const slug = `e2e-invlimits-${Date.now()}`;
  await createCommunityDirect(adminEmail, slug, "Invite Limits e2e", "invite_only", "reglas de prueba");

  const adminCode = `ADMINJOIN-${Date.now()}`;
  await createDirectInvite(adminEmail, slug, adminCode);

  const memberContext = await browser.newContext();
  const memberPage = await memberContext.newPage();
  await signUpWithInviteCode(memberPage, "invlim-member", adminCode);

  await memberPage.goto(`/c/${slug}/invites`);
  await expect(memberPage.getByTestId("invite-quota")).toHaveText("te quedan 5 invitaciones este mes.");

  // Creating a link does not itself use up quota - only a join does.
  await memberPage.getByRole("button", { name: "generar un link nuevo" }).click();
  await memberPage.waitForURL(new RegExp(`/c/${slug}/invites`));
  await expect(memberPage.getByTestId("invite-quota")).toHaveText("te quedan 5 invitaciones este mes.");

  const memberCode = (await memberPage.locator("p.font-mono.text-sm").first().textContent())?.trim();
  expect(memberCode).toBeTruthy();

  const guestContext = await browser.newContext();
  const guestPage = await guestContext.newPage();
  await signUpWithInviteCode(guestPage, "invlim-guest", memberCode!);

  await memberPage.goto(`/c/${slug}/invites`);
  await expect(memberPage.getByTestId("invite-quota")).toHaveText("te quedan 4 invitaciones este mes.");

  await adminContext.close();
  await memberContext.close();
  await guestContext.close();
});

test("a capped member's link refuses a new join with a message that doesn't blame the invitee", async ({ browser }) => {
  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  const adminEmail = await joinFaroAndVerify(adminPage, "invlim2-admin");
  const slug = `e2e-invlimits2-${Date.now()}`;
  await createCommunityDirect(adminEmail, slug, "Invite Limits e2e 2", "invite_only", "reglas de prueba");

  const adminCode = `ADMINJOIN2-${Date.now()}`;
  await createDirectInvite(adminEmail, slug, adminCode);

  const memberContext = await browser.newContext();
  const memberPage = await memberContext.newPage();
  await signUpWithInviteCode(memberPage, "invlim2-member", adminCode);

  await memberPage.goto(`/c/${slug}/invites`);
  await memberPage.getByRole("button", { name: "generar un link nuevo" }).click();
  await memberPage.waitForURL(new RegExp(`/c/${slug}/invites`));
  const memberCode = (await memberPage.locator("p.font-mono.text-sm").first().textContent())?.trim();
  expect(memberCode).toBeTruthy();

  // Fill 4 of the member's 5 monthly joins without a real sign-up each time
  // (the counting and cap-enforcement logic itself is covered end to end by
  // supabase/tests/invite_limits_test.sql); then one real join brings the
  // member to exactly their cap.
  await seedMonthlyInviteJoins(slug, memberCode!, 4);

  const fifthContext = await browser.newContext();
  const fifthPage = await fifthContext.newPage();
  await signUpWithInviteCode(fifthPage, "invlim2-fifth", memberCode!);

  await memberPage.goto(`/c/${slug}/invites`);
  await expect(memberPage.getByTestId("invite-quota")).toHaveText("llegaste al límite de invitaciones de este mes.");

  // The 6th join through the same link is refused with a clear message -
  // not the invitee's fault, the inviter is at their monthly limit.
  const sixthContext = await browser.newContext();
  const sixthPage = await sixthContext.newPage();
  await signUpWithInviteCode(sixthPage, "invlim2-sixth", memberCode!);

  await sixthPage.waitForURL(/\/onboarding\?error=invite_capped/);
  await expect(sixthPage.getByText("ya usó sus invitaciones de este mes", { exact: false })).toBeVisible();

  await adminContext.close();
  await memberContext.close();
  await fifthContext.close();
  await sixthContext.close();
});
