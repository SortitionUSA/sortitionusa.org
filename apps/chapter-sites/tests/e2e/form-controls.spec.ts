import { expect, test } from "@playwright/test";
import { chapterContext, chooseInCombobox, loginAs, originFor } from "./helpers";

/**
 * The enhanced controls, driven the way a person drives them.
 *
 * Both components render the native element and let a library take it over, so
 * every test here has a trap to avoid: Tom Select leaves the <select> in the
 * DOM and flatpickr leaves the <input>, which means a test that sets those
 * directly passes whether or not the enhancement ever loaded. These go through
 * the visible control, and the last one turns JavaScript off to check the
 * plain markup underneath still carries a save on its own.
 */

test("a combobox picks a value and the form saves it", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/design");
  await expect(page.locator("#themeAccentKey + .ts-wrapper .ts-control")).toBeVisible();

  await chooseInCombobox(page, "themeAccentKey", "Clay");
  await page.click('button[type="submit"]:has-text("Save changes")');

  // Read back from the native element, which is what the form actually posts.
  await expect(page.locator("#themeAccentKey")).toHaveValue("clay");
});

test("a long list filters as you type", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/design");
  // Time zones and states get a search box; a four-option list does not.
  const zones = page.locator("#timezone + .ts-wrapper");
  await zones.locator(".ts-control").click();

  const options = zones.locator(".ts-dropdown .option");
  await expect(options.first()).toBeVisible();
  const unfiltered = await options.count();
  expect(unfiltered).toBeGreaterThan(1);

  await page.keyboard.type("Denver");
  // Not an exact count: the library scores matches rather than substring-
  // testing them, so pinning a number here would break on a scoring change
  // without anything actually being wrong.
  await expect(options).not.toHaveCount(unfiltered);
  await expect(options.first()).toContainText("Denver");
  await options.first().click();

  await page.click('button[type="submit"]:has-text("Save changes")');
  await expect(page.locator("#timezone")).toHaveValue("America/Denver");
});

test("a date is chosen from the calendar and submits the format the action parses", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/events");
  await page.fill("#title", "Picked from the calendar");
  await page.locator("#startDate").click();
  await expect(page.locator(".flatpickr-calendar.open")).toBeVisible();
  await page.locator(".flatpickr-calendar.open .flatpickr-day.today").click();

  // YYYY-MM-DD, the same string the native input posted before it was enhanced.
  await expect(page.locator("#startDate")).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);

  await chooseInCombobox(page, "startTime", "6:30 PM");
  await page.click('button[type="submit"]:has-text("Add event")');
  await expect(page.locator(".card").filter({ hasText: "Picked from the calendar" })).toHaveCount(1);

  await context.close();
});

test("the time field offers quarter hours and can be searched", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/events");

  // 96 quarter-hours across the day, labelled the way a chapter says them.
  await expect(page.locator("#startTime option")).toHaveCount(96);
  await expect(page.locator("#startTime option[value='18:30']")).toHaveText("6:30 PM");
  // The grid is the offer now, not a rule applied after the fact — there is
  // no 18:07 to type, so nothing has to be snapped back.
  await expect(page.locator("#startTime option[value='18:07']")).toHaveCount(0);

  // Past eight options Combobox turns on search, which is what keeps a
  // 96-item list faster than a clock.
  await expect(page.locator("#startTime")).toHaveAttribute("data-search", "1");
  await chooseInCombobox(page, "startTime", "6:30 PM");
  await expect(page.locator("#startTime")).toHaveValue("18:30");

  await context.close();
});

test("duration offers half hours up to six, and no more", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/events");

  await expect(page.locator("#durationMinutes option")).toHaveCount(12);
  await expect(page.locator("#durationMinutes option[value='30']")).toHaveText("30 min");
  await expect(page.locator("#durationMinutes option[value='90']")).toHaveText("1 hr 30 min");
  await expect(page.locator("#durationMinutes option[value='360']")).toHaveText("6 hr");
  // Twelve short options need no search box; ninety-six times of day do.
  await expect(page.locator("#durationMinutes")).not.toHaveAttribute("data-search", "1");
  // An hour is the common case, so it is what the form opens on.
  await expect(page.locator("#durationMinutes")).toHaveValue("60");

  await context.close();
});

test("without JavaScript the plain select and date input still save", async ({ browser }) => {
  const noJs = await browser.newContext({
    baseURL: originFor("dc"),
    ignoreHTTPSErrors: true,
    javaScriptEnabled: false,
  });
  const page = await noJs.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/events");
  // Nothing enhanced anything, so the markup is what it always was.
  await expect(page.locator(".ts-wrapper")).toHaveCount(0);
  await expect(page.locator("#startDate")).toHaveAttribute("type", "date");
  // The quarter-hour grid is the option list itself, so it survives with no
  // script running rather than depending on one.
  await expect(page.locator("#startTime option")).toHaveCount(96);

  await page.fill("#title", "Saved with no JavaScript");
  await page.fill("#startDate", "2031-05-06");
  await page.selectOption("#startTime", "12:15");
  await page.selectOption("#durationMinutes", "90");
  await page.selectOption("#recurrenceType", "none");
  await page.click('button[type="submit"]:has-text("Add event")');

  await expect(page.locator(".card").filter({ hasText: "Saved with no JavaScript" })).toHaveCount(1);

  await noJs.close();
});
