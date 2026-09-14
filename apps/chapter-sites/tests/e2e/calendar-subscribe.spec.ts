import { expect, test, type BrowserContext } from "@playwright/test";
import { chapterContext, fetchAsTenant, loginAs, originFor } from "./helpers";

/**
 * A fetch carrying no cookie at all — what Google's fetcher is.
 *
 * fetchAsTenant attaches the browser context's cookies by default, which is
 * right for the API tests that stand in for a signed-in browser and exactly
 * wrong here: it would prove the feed works for someone who is logged in,
 * which is the one client that never fetches it.
 */
function fetchAsGoogle(context: BrowserContext, slug: string, path: string) {
  return fetchAsTenant(context, slug, path, { headers: { Cookie: "" } });
}

/**
 * Subscribing is a journey that leaves the browser: the visitor copies a URL,
 * and something that is not this browser — Google's fetcher, carrying no
 * cookie — comes back for it later. That second half is what these check, by
 * fetching the feed with no session at all.
 */

test("a public chapter offers a feed anyone can subscribe to", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await page.goto("/events");

  const google = page.locator("a:has-text('Add to Google Calendar')");
  await expect(google).toBeVisible();

  // The link has to hand Google a webcal:// URL. An https one imports the
  // events once and never updates, which looks identical on the day it is
  // added and is the whole difference between syncing and not.
  const href = await google.getAttribute("href");
  const cid = new URL(href!).searchParams.get("cid");
  expect(cid).toMatch(/^webcal:\/\//);
  expect(cid).toContain("/api/events/feed.ics");

  // And the feed itself answers with no session — which is the only way
  // Google could ever read it.
  const response = await fetchAsGoogle(context, "dc", "/api/events/feed.ics");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/calendar");
  expect(await response.text()).toContain("BEGIN:VCALENDAR");

  await context.close();
});

test("a members-only chapter publishes no anonymous feed", async ({ browser }) => {
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();
  await loginAs(page, "member-nyc@example.com");

  // Even to a member, the panel offers the personal address rather than a
  // public one: the public URL does not exist for this chapter.
  await page.goto("/events");
  await expect(page.locator("button:has-text('Get my calendar address')")).toBeVisible();

  const anonymous = await fetchAsGoogle(context, "nyc", "/api/events/feed.ics");
  expect(anonymous.status()).toBe(404);

  await context.close();
});

test("a member mints a personal address that syncs without a session", async ({ browser }) => {
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();
  await loginAs(page, "member-nyc@example.com");

  await page.goto("/events");
  await page.click("button:has-text('Get my calendar address')");

  // Shown exactly once, because only its hash is stored.
  const url = await page.locator("#feed-url").inputValue();
  expect(url).toContain("/api/events/feed/");

  const path = new URL(url).pathname;
  const feed = await fetchAsGoogle(context, "nyc", path);
  expect(feed.status()).toBe(200);
  expect(await feed.text()).toContain("BEGIN:VCALENDAR");

  // Reloading the page can't reproduce it — the offer becomes "generate a new
  // one", which is the honest consequence of storing a hash.
  await page.goto("/events");
  await expect(page.locator("#feed-url")).toHaveCount(0);
  await expect(page.locator("button:has-text('Generate a new address')")).toBeVisible();

  // Turning it off stops the subscription at the next fetch.
  await page.click("button:has-text('Turn off my calendar address')");
  const afterRevoke = await fetchAsGoogle(context, "nyc", path);
  expect(afterRevoke.status()).toBe(404);

  await context.close();
});

test("one chapter's address does not read another chapter's calendar", async ({ browser }) => {
  // The tenancy rule on a route with no session to read it from.
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();
  await loginAs(page, "member-nyc@example.com");

  await page.goto("/events");
  await page.click("button:has-text('Get my calendar address')");
  const path = new URL(await page.locator("#feed-url").inputValue()).pathname;

  const onNyc = await fetchAsGoogle(context, "nyc", path);
  expect(onNyc.status()).toBe(200);

  const onDc = await fetchAsGoogle(context, "dc", path);
  expect(onDc.status()).toBe(404);

  await context.close();
});

test("an anonymous visitor to a public chapter needs no account to subscribe", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await page.goto("/events");
  // No session, so nothing to mint — but the public feed is right there.
  await expect(page.locator("a:has-text('Add to Google Calendar')")).toBeVisible();
  await expect(page.locator("button:has-text('Get my calendar address')")).toHaveCount(0);
  await expect(page.locator("#feed-url")).toHaveValue(`${originFor("dc")}/api/events/feed.ics`);

  await context.close();
});
