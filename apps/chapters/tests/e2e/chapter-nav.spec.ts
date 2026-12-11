import { expect, test } from "@playwright/test";
import { chapterContext, loginAs, originFor } from "./helpers";

test("the header says whose site it is, and offers each reader the pages they can open", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  const header = page.locator("header.site-header");

  await page.goto("/");
  await expect(header.locator(".chapter-home")).toHaveText("DC Chapter");
  await expect(header.locator(".chapter-brand p")).toHaveText("a chapter of Sortition USA");
  await expect(header.getByRole("link", { name: "Log in" })).toBeVisible();
  await expect(header.locator("nav a")).toHaveCount(0);

  await loginAs(page, "admin@example.com");
  await page.goto("/");
  await expect(header.locator("nav a")).toHaveText(["Members", "Settings"]);

  for (const label of ["Members", "Settings"]) {
    await header.locator(`nav a:has-text("${label}")`).click();
    await expect(page.locator("main h1")).toHaveText(label);
    await header.locator(".chapter-home").click();
    await expect(page.locator("h1")).toHaveText("DC Chapter");
  }

  await context.close();
});

test("the pages folded into these three lead to where they went", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  for (const [from, to] of [
    ["/about", "/"],
    ["/admin", "/settings"],
    ["/admin/design", "/settings"],
    ["/admin/roles", "/members"],
  ] as const) {
    const response = await page.goto(from);
    expect(response!.status(), from).toBe(200);
    expect(new URL(page.url()).pathname, from).toBe(to);
  }

  await context.close();
});

/*
 * Both month tests below drive the server-rendered month grid, which no page
 * shows now: a chapter's calendar is an embedded Google Calendar, and
 * paging it is Google's iframe rather than our `?month=` link. The grid
 * itself is kept, unreferenced, in theme/components/InternalEventsCalendar.astro
 * against a pivot back to rendering a feed ourselves — so these are skipped
 * rather than deleted, and are what to re-point at it if that happens.
 */
test.skip("the calendar steps between months without JavaScript", async ({ browser }) => {
  // The month grid is rendered on the server and paged by an ordinary link,
  // which is the point of building it that way rather than as a client-side
  // widget — so it is checked in a browser that runs nothing.
  const context = await browser.newContext({
    baseURL: originFor("dc"),
    ignoreHTTPSErrors: true,
    javaScriptEnabled: false,
  });
  const page = await context.newPage();

  await page.goto("/events");
  const heading = page.locator("#calendar-month");
  const shown = await heading.textContent();

  await page.click('.calendar-bar a[rel="next"]');
  await expect(heading).not.toHaveText(shown!);
  await expect(page).toHaveURL(/\/events\?month=\d{4}-\d{2}$/);

  await page.click('.calendar-bar a[rel="prev"]');
  await expect(heading).toHaveText(shown!);

  await context.close();
});

test.skip("a month that isn't one renders this month rather than an error", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  const thisMonth = await (await page.goto("/events"))!.ok();
  expect(thisMonth).toBe(true);
  const heading = await page.locator("#calendar-month").textContent();

  const response = await page.goto("/events?month=not-a-month");
  expect(response!.status()).toBe(200);
  await expect(page.locator("#calendar-month")).toHaveText(heading!);

  await context.close();
});

test("a trailing slash redirects to the one canonical URL", async ({ browser }) => {
  /*
   * `trailingSlash: "never"` (astro.config.mjs). Left at Astro's default,
   * /members and /members/ are one route and two strings — which is how a
   * members-only chapter came to serve a page to anyone who appended a
   * slash. Only this tier can see it: the redirect is Astro's router, above
   * the middleware the integration tests call directly.
   */
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  for (const path of ["/members", "/settings", "/account"]) {
    const response = await page.goto(`${path}/`);
    expect(response!.status(), path).toBe(200);
    expect(new URL(page.url()).pathname, path).toBe(path);
  }

  await context.close();
});

test("a members-only chapter refuses the slashed spelling too", async ({ browser }) => {
  // The regression itself, end to end: a closed chapter's page, slashed, lands an
  // anonymous visitor on the login page, not on the page.
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();

  for (const path of ["/members/", "/settings/", "/account/"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/login/);
  }

  await context.close();
});
