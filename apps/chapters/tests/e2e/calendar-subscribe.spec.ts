import { expect, test } from "@playwright/test";
import { chapterContext, loginAs } from "./helpers";

/**
 * Subscribing now leaves for Google rather than for us: a chapter's calendar
 * *is* a Google Calendar, so every link on this panel addresses
 * calendar.google.com directly and there is no feed of ours to mint, hash or
 * revoke. What's left worth checking in a browser is that the three links are
 * built from the chapter's stored id and point where a calendar app can
 * actually follow them — and that a chapter with no calendar offers none of
 * it.
 *
 * The id itself comes from tests/e2e/seed.sql; nothing here fetches Google.
 */

const SEEDED_ID = "dc-seed@group.calendar.google.com";
const ENCODED_ID = encodeURIComponent(SEEDED_ID);

test("a chapter with a calendar offers it three ways", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await page.goto("/");

  // The agenda itself, read-only: these are Google's events, not ours.
  expect(await page.locator("iframe.agenda-embed").getAttribute("src")).toContain(`src=${ENCODED_ID}`);

  // Google's own add-a-calendar flow, which is what makes this a
  // subscription rather than a one-time import.
  const google = page.locator("a:has-text('Add to Google Calendar')");
  // The panel starts collapsed, and opens from its heading.
  await expect(google).toBeHidden();
  await page.getByRole("heading", { name: "Subscribe to this calendar" }).click();
  await expect(google).toBeVisible();
  expect(await google.getAttribute("href")).toBe(
    `https://calendar.google.com/calendar/render?cid=${ENCODED_ID}`,
  );

  // webcal:// for the clients that speak it. An https:// URL here imports
  // once and never updates, which looks identical on the day it is added.
  const webcal = page.locator("a:has-text('Add to Apple Calendar or Outlook')");
  expect(await webcal.getAttribute("href")).toBe(
    `webcal://calendar.google.com/calendar/ical/${ENCODED_ID}/public/basic.ics`,
  );

  // And the plain address, for pasting into anything else.
  await expect(page.locator("#feed-url")).toHaveValue(
    `https://calendar.google.com/calendar/ical/${ENCODED_ID}/public/basic.ics`,
  );

  await context.close();
});

test("the panel says the calendar's privacy is Google's, not ours", async ({ browser }) => {
  // The one thing about this arrangement a chapter admin could get wrong: the
  // calendar has to be publicly shared for us to show it at all, so a
  // members-only chapter's meetings are readable by anyone holding the
  // address. Saying so on the panel is the whole mitigation.
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await page.goto("/");
  await expect(page.locator(".subscribe")).toContainText("anyone with this address can read it");

  await context.close();
});

test("a chapter with no calendar offers nothing to subscribe to", async ({ browser }) => {
  const context = await chapterContext(browser, "sf");
  const page = await context.newPage();

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Public events" })).toHaveCount(0);
  await expect(page.locator(".subscribe")).toHaveCount(0);
  await expect(page.locator("iframe")).toHaveCount(0);

  await context.close();
});

test("a members-only chapter still gates the page the calendar sits on", async ({ browser }) => {
  // Google's sharing setting decides who can read the calendar; ours still
  // decides who can read the page. The second half is what this pins — the
  // embed must not make the page it is on public for a closed chapter.
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();

  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);

  await loginAs(page, "member-nyc@example.com");
  await page.goto("/");
  await expect(page.locator("main h1")).toHaveText("NYC Chapter");

  await context.close();
});
