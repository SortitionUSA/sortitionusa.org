import { expect, test } from "@playwright/test";
import { chapterContext, loginAs, originFor } from "./helpers";

/**
 * Every subdomain leads with what a visitor came for, and the admin side is a
 * link out of that. The link is the part worth pinning: it is offered from the
 * same check the destination makes, so a header that appears is a header whose
 * link works — and one that doesn't appear is the only correct answer for
 * someone the admin page would refuse.
 */

test("the global host's root is the map, for anyone with a role anywhere", async ({ browser }) => {
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();
  await loginAs(page, "member-nyc@example.com");

  const response = await page.goto(`${originFor("chapters")}/`);
  expect(response!.status()).toBe(200);
  await expect(page.locator("h1")).toHaveText("Sortition USA local chapters");

  // The global host leads with the wordmark, but a plain member has no admin
  // area anywhere, so they are offered no way in.
  await expect(page.locator("header.site-header img[alt='Sortition USA']")).toBeVisible();
  await expect(page.locator("header.site-header a:has-text('Admin')")).toHaveCount(0);

  await context.close();
});

test("a global admin gets an Admin link from the map", async ({ browser }) => {
  const context = await chapterContext(browser, "chapters");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto("/");
  await page.click("header.site-header a:has-text('Admin')");

  await expect(page).toHaveURL(`${originFor("chapters")}/admin`);
  await expect(page.locator("h1")).toHaveText("Welcome");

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
  // The hero says whose site this is a few hundred pixels lower, so the home
  // page's bar doesn't repeat the chapter's name.
  await expect(page.locator("header.site-header .site-title")).toHaveCount(0);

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
