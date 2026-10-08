import { expect, test } from "@playwright/test";
import { chapterContext, originFor } from "./helpers";

/**
 * The nav is a cross-page journey by definition, which is what earns it a
 * browser test: the header has to carry a visitor from the home page to each
 * of the other three and back, and the way back is the chapter's name — which
 * only appears once they have left the home page.
 */
test("an anonymous visitor walks a chapter's pages from the header", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await page.goto("/");

  for (const [label, heading] of [
    ["About", "About DC Chapter"],
    ["Events", "Events"],
    ["Location", "Meeting location"],
  ] as const) {
    await page.click(`header.site-header nav a:has-text("${label}")`);
    await expect(page.locator("main h1")).toHaveText(heading);
    // The bar marks where you are, so the nav can't be read as three links to
    // somewhere else.
    await expect(page.locator(`header.site-header nav a[aria-current="page"]`)).toHaveText(label);

    await page.click("header.site-header .site-title");
    await expect(page.locator("h1")).toHaveText("DC Chapter");
  }

  await context.close();
});

/*
 * Both month tests below drive the server-rendered month grid, which /events
 * no longer shows: a chapter's calendar is an embedded Google Calendar, and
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
   * /about and /about/ are one route and two strings — which is how a
   * members-only chapter came to serve /about/ to anyone who appended a
   * slash. Only this tier can see it: the redirect is Astro's router, above
   * the middleware the integration tests call directly.
   */
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  for (const path of ["/about", "/events", "/location"]) {
    const response = await page.goto(`${path}/`);
    expect(response!.status(), path).toBe(200);
    expect(new URL(page.url()).pathname, path).toBe(path);
  }

  await context.close();
});

test("a members-only chapter refuses the slashed spelling too", async ({ browser }) => {
  // The regression itself, end to end: /about/ on a closed chapter lands an
  // anonymous visitor on the login page, not on the chapter's About page.
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();

  for (const path of ["/about/", "/events/", "/location/"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/login/);
  }

  await context.close();
});
