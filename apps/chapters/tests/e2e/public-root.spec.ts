import { expect, test } from "@playwright/test";
import { WEBSITE_ORIGIN, chapterContext, loginAs, originFor } from "./helpers";

/**
 * Every subdomain leads with what a visitor came for, and the admin side is a
 * link out of that. The link is the part worth pinning: it is offered from the
 * same check the destination makes, so a header that appears is a header whose
 * link works — and one that doesn't appear is the only correct answer for
 * someone the admin page would refuse.
 */

test("the accounts host's root sends a global admin to the global admin, on the main website", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  const response = await page.goto("/");
  expect(response!.status()).toBe(200);
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/people`);
  await expect(page.locator("h1")).toHaveText("People");

  await context.close();
});

test("a member is welcomed at the accounts host's root and turned away from the global admin", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();
  await loginAs(page, "member-nyc@example.com");

  await page.goto(`${originFor("accounts")}/`);
  await expect(page.locator("h1")).toHaveText("Welcome to Sortition USA");

  const response = await page.goto(`${WEBSITE_ORIGIN}/admin`);
  expect(response!.status()).toBe(403);

  await context.close();
});

test("a chapter admin gets one from their own public home page", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/");
  await page.click("header.site-header a:has-text('Settings')");

  await expect(page).toHaveURL(`${originFor("dc")}/settings`);

  await context.close();
});

test("an anonymous visitor to a chapter gets its public page and no way into the others", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("DC Chapter");
  for (const label of ["Members", "Settings"]) {
    await expect(page.locator(`header.site-header a:has-text("${label}")`)).toHaveCount(0);
  }
  await expect(page).toHaveTitle("DC Chapter · Sortition USA");

  await context.close();
});

test("the global admin's pages live under the main website's /admin", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  for (const [path, heading] of [
    ["/admin/people", "People"],
    ["/admin/roles", "Roles"],
    ["/admin/teams", "Teams"],
    ["/admin/donations", "Donations"],
    ["/admin/socials", "Socials"],
    ["/admin/resources", "Resources"],
  ] as const) {
    const response = await page.goto(`${WEBSITE_ORIGIN}${path}`);
    expect(response!.status(), path).toBe(200);
    await expect(page.locator("h1")).toHaveText(heading);
  }

  await context.close();
});
