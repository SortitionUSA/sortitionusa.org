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

  await page.goto("/settings");
  await expect(page.locator("#themeAccentKey + .ts-wrapper .ts-control")).toBeVisible();

  // The label is the showing skin's name for the group; the key is what is stored.
  const label = (await page.locator('#themeAccentKey option[value="clay"]').textContent())!.trim();
  await chooseInCombobox(page, "themeAccentKey", label);
  await page.click('button[type="submit"]:has-text("Save other settings")');

  // Read back from the native element, which is what the form actually posts.
  await expect(page.locator("#themeAccentKey")).toHaveValue("clay");
});

test("a combobox's value sits in the middle of the control", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  // One list with a search box and one without, since Tom Select lays the two
  // out differently.
  await page.goto("/settings");
  for (const id of ["themeAccentKey", "timezone"]) {
    const control = page.locator(`#${id} + .ts-wrapper .ts-control`);
    await expect(control.locator(".item")).toBeVisible();
    // The text's own box, not the item's: an item stretched to the control's
    // height is centred however high its text sits inside it.
    const offset = await control.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element.querySelector(".item")!);
      const text = range.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      return text.top + text.height / 2 - (box.top + box.height / 2);
    });
    expect(Math.abs(offset), `#${id}'s value is ${offset}px off centre`).toBeLessThanOrEqual(1);
  }
  await context.close();
});

test("a long list filters as you type", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/settings");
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

  await page.click('button[type="submit"]:has-text("Save other settings")');
  await expect(page.locator("#timezone")).toHaveValue("America/Denver");
});

test("what's typed in a combobox takes the place of what's chosen", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/settings");
  const timezone = page.locator("#timezone + .ts-wrapper");
  const chosen = timezone.locator(".ts-control .item");
  await timezone.locator(".ts-control").click();
  await expect(timezone.locator(".ts-dropdown .option").first()).toBeVisible();
  await expect(chosen).toBeVisible();
  // A space finds nothing, so it isn't typing yet.
  await page.keyboard.press("Space");
  await expect(chosen).toBeVisible();
  await page.keyboard.type("a");
  await expect(chosen).toBeHidden();

  // Leaving without choosing puts it back.
  await page.keyboard.press("Tab");
  await expect(chosen).toBeVisible();

  await context.close();
});

test("a combobox's empty option is its placeholder, listed only as the way back to it", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "sf");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto("/settings");
  const state = page.locator("#stateCode + .ts-wrapper");
  const option = (label: string) => state.locator(".ts-dropdown .option", { hasText: label });
  await chooseInCombobox(page, "stateCode", "Ohio");
  await expect(page.locator("#stateCode")).toHaveValue("OH");

  await chooseInCombobox(page, "stateCode", "Not on the map");
  await expect(page.locator("#stateCode")).toHaveValue("");
  await expect(state.locator(".ts-control .item")).toHaveText("Not on the map");
  await state.locator(".ts-control").click();
  await expect(option("Ohio")).toBeVisible();
  await expect(option("Not on the map")).toBeHidden();
  // Enter keeps it, rather than choosing the first state.
  await page.keyboard.press("Enter");
  await expect(option("Ohio")).toBeHidden();
  await expect(page.locator("#stateCode")).toHaveValue("");

  // Deleting what's chosen leaves the placeholder, not a blank control, and the list open.
  await chooseInCombobox(page, "stateCode", "Ohio");
  await state.locator(".ts-control").click();
  await expect(option("Ohio")).toBeVisible();
  await page.keyboard.press("Backspace");
  await expect(option("Ohio")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(option("Ohio")).toBeHidden();
  await expect(page.locator("#stateCode")).toHaveValue("");
  await expect(state.locator(".ts-control .item")).toHaveText("Not on the map");

  // Backspace before what's typed takes away neither that nor what's chosen.
  await chooseInCombobox(page, "stateCode", "Ohio");
  await state.locator(".ts-control").click();
  await expect(option("Ohio")).toBeVisible();
  await page.keyboard.type("tex");
  await page.keyboard.press("Home");
  await page.keyboard.press("Backspace");
  await expect(state.locator(".ts-control input")).toHaveValue("tex");
  await expect(page.locator("#stateCode")).toHaveValue("OH");

  await context.close();
});

test("every label names a control the browser can follow", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  // The admin page, because it carries both sides of the threshold this is
  // about: seven accent colours get no search box, while the time zones do
  // (Combobox.astro, >8 options). Tom Select repoints each label at the
  // element it focuses, and for a list with no search box that is a <div> —
  // which `for` may not name. Waiting on the no-search wrapper is what makes
  // the scan below meaningful: before it mounts there is nothing to repoint.
  await page.goto("/settings");
  await expect(page.locator("#themeAccentKey + .ts-wrapper .ts-control")).toBeVisible();
  await expect(page.locator("#themeAccentKey")).not.toHaveAttribute("data-search", "1");
  await expect(page.locator("#timezone")).toHaveAttribute("data-search", "1");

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
  await page.locator('label:text-is("Accent color")').click();
  await expect(page.locator("#themeAccentKey + .ts-wrapper")).toHaveClass(/dropdown-active/);

  await context.close();
});

/*
 * Everything from here down drove the create-event form, which no page
 * shows now — a chapter's calendar is a linked Google Calendar, one text field
 * on its admin page. What they cover and no live page now does:
 * <DateField>'s flatpickr enhancement, Combobox's explicit
 * `searchable={false}` override (the admin page only ever lets the option
 * count decide), and the no-JS fallback for all of these. <Reveal>'s
 * disable-when-hidden behaviour is covered on the admin page's
 * locality, in ./chapter-level.spec.ts. They are skipped rather than deleted because every one of those
 * components still ships; the next form to use them is what to re-point
 * these at.
 *
 * The recurrence logic underneath them keeps direct coverage in
 * tests/unit/recurrence-pattern.spec.ts and tests/unit/rrule.spec.ts.
 */

test.skip("a date is chosen from the calendar and submits the format the action parses", async ({
  browser,
}) => {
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

test.skip("a list long enough to need typing gets a search box, and a short one doesn't", async ({
  browser,
}) => {
  // Combobox decides this from the length of the list it was handed
  // (src/theme/components/Combobox.astro), so it can only be seen on a
  // rendered page — unlike the lists themselves, which are pinned in
  // tests/unit/event-form-options.spec.ts.
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/events");

  // Ninety-six times of day, against twelve durations: the two sides of the
  // threshold, on one form, which is the only place they can disagree.
  await expect(page.locator("#startTime")).toHaveAttribute("data-search", "1");
  await expect(page.locator("#durationMinutes")).not.toHaveAttribute("data-search", "1");

  // And the value the enhanced control writes back is the one the native
  // <select> posts.
  await chooseInCombobox(page, "startTime", "6:30 PM");
  await expect(page.locator("#startTime")).toHaveValue("18:30");

  await context.close();
});

test.skip("the form asks about recurrence only when the event recurs", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "editor@example.com");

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

test.skip("the repeat patterns on offer describe the date that was picked", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "editor@example.com");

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

test.skip("changing the date restates the answer rather than losing it", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "editor@example.com");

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

test.skip("a series on the last Sunday keeps landing on the last Sunday", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "editor@example.com");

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

test.skip("without JavaScript the plain select and date input still save", async ({ browser }) => {
  const noJs = await browser.newContext({
    baseURL: originFor("dc"),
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
