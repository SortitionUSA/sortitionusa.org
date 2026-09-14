import { expect, test, type Page } from "@playwright/test";
import { chapterContext, chooseInCombobox, loginAs, originFor } from "./helpers";

/**
 * Picks a date through flatpickr's own instance.
 *
 * Not the trap this file warns about: setting `input.value` would pass whether
 * or not the enhancement ever loaded, while reaching for `_flatpickr` throws
 * the moment it hasn't. Typing into the field doesn't do — the calendar stays
 * on whatever month it was already showing, and clicking a day of another
 * month means walking there through the arrows.
 */
async function pickDate(page: Page, date: string): Promise<void> {
  await page.$eval(
    "#startDate",
    (input, value) => {
      const picker = (input as HTMLInputElement & { _flatpickr?: FlatpickrHandle })._flatpickr;
      if (!picker) throw new Error("the date field was never enhanced");
      picker.setDate(value, true);
      picker.close();
    },
    date,
  );
  await expect(page.locator("#startDate")).toHaveValue(date);
}

/** The two calls above, which flatpickr's own types aren't imported for. */
interface FlatpickrHandle {
  setDate(date: string, fireChange: boolean): void;
  close(): void;
}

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

test("every label names a control the browser can follow", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/events");
  await expect(page.locator("#durationMinutes + .ts-wrapper .ts-control")).toBeVisible();

  // Tom Select repoints each label at the element it focuses, and for a list
  // with no search box that is a <div> — which `for` may not name.
  const dangling = await page.evaluate(() =>
    [...document.querySelectorAll("label[for]")]
      .filter((label) => {
        const target = document.getElementById(label.getAttribute("for") ?? "");
        return !(
          target instanceof HTMLInputElement ||
          target instanceof HTMLSelectElement ||
          target instanceof HTMLTextAreaElement
        );
      })
      .map((label) => label.textContent),
  );
  expect(dangling).toEqual([]);

  // And the label still opens the control it describes.
  await page.locator('label:text-is("Duration")').click();
  await expect(page.locator("#durationMinutes + .ts-wrapper")).toHaveClass(/dropdown-active/);

  await context.close();
});

test("the form asks about recurrence only when the event recurs", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "coordinator@example.com");

  await page.goto("/admin/events");

  // A one-off has no pattern and no end, so neither is asked about. The field
  // is the collapsing wrapper — the control inside it keeps a height of its
  // own, clipped, which is why the state is asserted on the row that closes.
  const pattern = page.locator(".reveal", { has: page.locator("#recurrencePattern") });
  await expect(pattern).toBeHidden();
  // And a field nobody was shown must not post an answer either.
  await expect(page.locator("#recurrencePattern")).toBeDisabled();
  await expect(page.locator("#recurrenceEndDate")).toBeDisabled();

  await chooseInCombobox(page, "recurrenceType", "Monthly");
  await expect(pattern).toBeVisible();
  await expect(page.locator("#recurrencePattern")).toBeEnabled();

  await chooseInCombobox(page, "recurrenceType", "One-off");
  await expect(pattern).toBeHidden();
  await expect(page.locator("#recurrencePattern")).toBeDisabled();

  await context.close();
});

test("the repeat patterns on offer describe the date that was picked", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "coordinator@example.com");

  await page.goto("/admin/events");
  // Escape, because filling the field focuses it and flatpickr opens over
  // everything below — including the control this test is about to click.
  await page.fill("#startDate", "2026-09-27");
  await page.keyboard.press("Escape");
  await chooseInCombobox(page, "recurrenceType", "Monthly");

  // Sunday 27 September 2026 is the fourth Sunday and the last one, so it can
  // follow the date, the position, or the end of the month.
  const pattern = page.locator("#recurrencePattern + .ts-wrapper");
  await pattern.locator(".ts-control").click();
  await expect(pattern.locator(".ts-dropdown .option")).toHaveText([
    "Same day of the month (the 27th)",
    "Same weekday position (4th Sunday)",
    "Last of the month (last Sunday)",
  ]);
  await page.keyboard.press("Escape");

  // Monday 14 September has a third Monday behind it, so the end of the month
  // is not one of its answers.
  await page.fill("#startDate", "2026-09-14");
  await page.keyboard.press("Escape");
  await pattern.locator(".ts-control").click();
  await expect(pattern.locator(".ts-dropdown .option")).toHaveText([
    "Same day of the month (the 14th)",
    "Same weekday position (2nd Monday)",
  ]);

  await context.close();
});

test("changing the date restates the answer rather than losing it", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "coordinator@example.com");

  await page.goto("/admin/events");
  await pickDate(page, "2026-09-14");
  await chooseInCombobox(page, "recurrenceType", "Monthly");
  await chooseInCombobox(page, "recurrencePattern", "Same weekday position");

  const pattern = page.locator("#recurrencePattern + .ts-wrapper");
  // The value is read off the <select>, which is what the form posts: an
  // answer that survives on screen and not in the submission is lost.
  await pickDate(page, "2026-10-13");
  await expect(page.locator("#recurrencePattern")).toHaveValue("weekday");
  await expect(pattern).toContainText("Same weekday position (2nd Tuesday)");

  // 29 November 2026 is a fifth Sunday, so there is no position left to
  // repeat on — but the last Sunday is exactly what that date is.
  await pickDate(page, "2026-11-29");
  await expect(page.locator("#recurrencePattern")).toHaveValue("last");
  await expect(pattern).toContainText("Last of the month (last Sunday)");

  // Back to a date that offers all three: still repeating by weekday, and the
  // list still in its own order rather than the order options came back in.
  await pickDate(page, "2026-09-27");
  await expect(page.locator("#recurrencePattern")).toHaveValue("last");
  await pattern.locator(".ts-control").click();
  await expect(pattern.locator(".ts-dropdown .option")).toHaveText([
    "Same day of the month (the 27th)",
    "Same weekday position (4th Sunday)",
    "Last of the month (last Sunday)",
  ]);
  await page.keyboard.press("Escape");

  // And a date with no end-of-month answer keeps the weekday, not the number.
  await pickDate(page, "2026-09-14");
  await expect(page.locator("#recurrencePattern")).toHaveValue("weekday");

  await context.close();
});

test("a series on the last Sunday keeps landing on the last Sunday", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "coordinator@example.com");

  await page.goto("/admin/events");
  await page.fill("#title", "Last Sunday assembly");
  await page.fill("#startDate", "2026-09-27");
  await page.keyboard.press("Escape");
  await chooseInCombobox(page, "recurrenceType", "Monthly");
  await chooseInCombobox(page, "recurrencePattern", "Last of the month");
  await page.click('button[type="submit"]:has-text("Add event")');

  // Nobody typed a weekday or an ordinal; both were read off the date, and the
  // months that follow land on their own last Sunday rather than on the 27th.
  const card = page.locator(".card").filter({ hasText: "Last Sunday assembly" });
  await expect(card).toContainText("Sep 27, 2026");
  await expect(card).toContainText("Oct 25, 2026");
  await expect(card).toContainText("Nov 29, 2026");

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
