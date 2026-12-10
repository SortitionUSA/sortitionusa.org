import { expect, test } from "@playwright/test";
import { ROOT_DOMAIN, WEBSITE_ORIGIN, chapterContext, fetchAsTenant, loginAs } from "./helpers";

/**
 * Every form page answers its own POST by rendering a page, and that render
 * has to show what was just saved.
 *
 * The failure this guards against looks like nothing at all: our middleware
 * resolves the tenant and the session before Astro's action middleware runs
 * the action, so anything a page reads out of `locals` — rather than querying
 * for itself in frontmatter — is the row as it stood *before* the save. A
 * second navigation refreshes all of it, which is why no test in this file
 * navigates between saving and asserting. Doing so would pass against the bug.
 */

// Eight bytes is a whole PNG as far as the upload path is concerned: the type
// is detected by magic number alone (src/lib/r2/imageType.ts).
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test("Design renders the chapter it just saved", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/design");
  await page.fill("#description", "Visible the moment it is saved.");
  await page.selectOption("#themeAccentKey", "clay");
  await page.setInputFiles("#photo", {
    name: "group.png",
    mimeType: "image/png",
    buffer: PNG_SIGNATURE,
  });
  await page.click('button[type="submit"]:has-text("Save changes")');

  await expect(page.locator("p[role=status]")).toContainText("Saved.");
  await expect(page.locator("#description")).toHaveValue("Visible the moment it is saved.");

  // The accent comes from the chapter row by way of AdminLayout, so it is the
  // half of this a re-read in the page's own frontmatter would still miss.
  // The `clay` key is the skin's fourth color group.
  await expect(page.locator("html")).toHaveAttribute("style", /--color-accent: var\(--color-4-dark\)/);

  // An uploaded photo is the sharpest version of the bug: the previous key is
  // deleted from R2 as the new one is written, so a stale render doesn't just
  // show the old photo, it shows a broken image.
  const img = page.locator('img[alt="Current group photo"]');
  await expect(img).toHaveCount(1);
  const res = await fetchAsTenant(context, "dc", (await img.getAttribute("src")) ?? "");
  expect(res.status()).toBe(200);

  await context.close();
});

test("Your account renders the name it just saved", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/account");
  await page.fill("#displayName", "Dana Ruiz");
  await page.click('button[type="submit"]:has-text("Save")');

  await expect(page.locator("#displayName")).toHaveValue("Dana Ruiz");

  await context.close();
});

test("Your account renders the email setting it just saved, and offers it only to an admin", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/account");
  const setting = page.getByRole("checkbox", { name: /Email me when someone joins/ });
  await expect(setting).toBeChecked();
  await setting.uncheck();
  await page.locator("form", { has: setting }).getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  await expect(setting).not.toBeChecked();

  // Back on, for the tests after this one.
  await setting.check();
  await page.locator("form", { has: setting }).getByRole("button", { name: "Save" }).click();
  await expect(setting).toBeChecked();
  await context.close();

  const memberContext = await chapterContext(browser, "nyc");
  const memberPage = await memberContext.newPage();
  await loginAs(memberPage, "member-nyc@example.com");
  await memberPage.goto("/account");
  await expect(memberPage.getByRole("heading", { name: "Your account" })).toBeVisible();
  await expect(memberPage.getByRole("checkbox", { name: /Email me when someone joins/ })).toHaveCount(0);
  await memberContext.close();
});

test("Roles renders the grant and the revoke it just made", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/roles");
  await page.fill("#email", "render-check@example.com");
  await page.selectOption("#role", "editor");
  await page.click('button[type="submit"]:has-text("Grant")');

  const row = page.locator("tbody tr", { hasText: "render-check@example.com" });
  await expect(row).toContainText("editor");

  await row.locator('button:has-text("Revoke")').click();
  await expect(page.locator("tbody tr", { hasText: "render-check@example.com" })).toHaveCount(0);

  await context.close();
});

test("Events renders the calendar it just disconnected", async ({ browser }) => {
  /*
   * Disconnecting is the only write on this page a browser test can make:
   * setting a calendar re-verifies it against Google, which this tier must
   * not reach, while clearing the field has nothing to verify. It is enough
   * to catch the bug this file is about — a stale render shows the old id
   * still in the field and the old calendar still embedded, under "Saved."
   *
   * On NYC because its seeded calendar is the one nothing else reads, and as
   * the global admin because NYC's own seeded member holds no capability here.
   */
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto("/admin/events");
  await expect(page.locator("#googleCalendarUrl")).toHaveValue("nyc-seed@group.calendar.google.com");
  await expect(page.locator("iframe.calendar-embed")).toHaveCount(1);

  await page.fill("#googleCalendarUrl", "");
  await page.click('button[type="submit"]:has-text("Save")');

  // No navigation between the save and these three — that is the whole point
  // of this file.
  await expect(page.locator("p[role=status]")).toContainText("Saved.");
  await expect(page.locator("#googleCalendarUrl")).toHaveValue("");
  await expect(page.locator("iframe.calendar-embed")).toHaveCount(0);

  // And the public page follows, rather than offering links to a calendar
  // nobody set. Safe to navigate for: the render check is already done.
  await page.goto("/events");
  await expect(page.locator(".subscribe")).toHaveCount(0);

  await context.close();
});

/*
 * Skipped with the rest of the create-event form: /admin/events no longer has
 * an event of ours to add or cancel. The listing this drove is kept,
 * unreferenced, in theme/components/InternalEventsSchedule.astro — re-point
 * this at it if we ever render a feed ourselves again.
 */
test.skip("Events renders the event it just added and the one it just cancelled", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/events");
  await page.fill("#title", "Render Check Assembly");
  await page.fill("#startDate", "2030-04-02");
  await page.selectOption("#startTime", "18:30");
  await page.click('button[type="submit"]:has-text("Add event")');

  const card = page.locator(".card").filter({ hasText: "Render Check Assembly" });
  await expect(card).toHaveCount(1);

  await card.locator('button:has-text("Cancel event")').click();
  await expect(page.locator(".card").filter({ hasText: "Render Check Assembly" })).toHaveCount(0);

  await context.close();
});

test("Chapters renders the chapter it just added", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await page.getByRole("button", { name: "Add a chapter" }).click();
  await page.fill("#slug", "sacramento");
  await page.fill("#displayName", "Sacramento Chapter");
  await page.click('button[type="submit"]:has-text("Add")');

  await expect(page.locator(".card").filter({ hasText: `sacramento.${ROOT_DOMAIN}` })).toHaveCount(1);

  await context.close();
});

test("Roles renders the admin it just granted and revoked", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/roles`);
  await page.getByRole("button", { name: "Grant…" }).click();
  await page.getByRole("button", { name: "Global admin", exact: true }).click();
  await page.fill("#email", "render-check-global@example.com");
  await page.click('button[type="submit"]:has-text("Grant global admin")');

  const row = page.locator("tr").filter({ hasText: "render-check-global@example.com" });
  await expect(row).toHaveCount(1);

  // Left as it was found: a lingering global admin is state every later spec
  // in this serial run would inherit.
  await row.getByRole("button").click();
  await page
    .getByRole("dialog", { name: "Revoke render-check-global@example.com's global admin?" })
    .getByRole("button", { name: "Revoke global admin" })
    .click();
  await expect(row).toHaveCount(0);

  await context.close();
});
