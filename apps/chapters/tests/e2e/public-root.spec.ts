import { expect, test } from "@playwright/test";
import { chapterContext, loginAs, originFor } from "./helpers";

/**
 * Every subdomain leads with what a visitor came for, and the admin side is a
 * link out of that. The link is the part worth pinning: it is offered from the
 * same check the destination makes, so a header that appears is a header whose
 * link works — and one that doesn't appear is the only correct answer for
 * someone the admin page would refuse.
 */

test("the global host's root is the admin dashboard", async ({ browser }) => {
  const context = await chapterContext(browser, "chapters");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  const response = await page.goto("/");
  expect(response!.status()).toBe(200);
  await expect(page.locator("h1")).toHaveText("Welcome");

  await context.close();
});

test("a member is welcomed at the global host's root and turned away from the dashboard", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();
  await loginAs(page, "member-nyc@example.com");

  await page.goto(`${originFor("chapters")}/`);
  await expect(page.locator("h1")).toHaveText("Welcome to Sortition USA");

  const response = await page.goto(`${originFor("chapters")}/admin`);
  expect(response!.status()).toBe(403);

  await context.close();
});

test("a chapter admin gets one from their own public home page", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/");
  await page.click("header.site-header a:has-text('Admin')");

  await expect(page).toHaveURL(`${originFor("dc")}/admin`);

  await context.close();
});

test("an anonymous visitor to a chapter gets the nav and no way into admin", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("DC Chapter");
  await expect(page.locator("header.site-header nav a")).toHaveText(["About", "Events", "Location"]);
  await expect(page.locator("header.site-header a:has-text('Admin')")).toHaveCount(0);
  // The bar says whose site this is; the home page's hero doesn't repeat it.
  await expect(page.locator("header.site-header .site-title")).toHaveText("DC Chapter");
  await expect(page).toHaveTitle("DC Chapter · Sortition USA");

  await context.close();
});

test("the global host's management pages live under /admin", async ({ browser }) => {
  const context = await chapterContext(browser, "chapters");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  for (const [path, heading] of [
    ["/admin", "Welcome"],
    ["/admin/chapters", "Chapters"],
    ["/admin/roles", "Global roles"],
  ] as const) {
    const response = await page.goto(path);
    expect(response!.status(), path).toBe(200);
    await expect(page.locator("h1")).toHaveText(heading);
  }

  await context.close();
});
