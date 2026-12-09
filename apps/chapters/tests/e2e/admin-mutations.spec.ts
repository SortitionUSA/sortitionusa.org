import { test, expect } from "@playwright/test";
import { chapterContext, loginAs } from "./helpers";

/**
 * These exercise the admin forms end to end — submit, then re-read the page
 * to confirm the change actually landed. The earlier suite only checked
 * navigation and gating, which is why every mutation being dead (actions
 * declared without `accept: "form"`, so they rejected FormData outright)
 * went unnoticed: the pages rendered fine, the buttons just did nothing.
 */

test("a chapter admin can open every admin page they have capabilities for", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  // Regression: the chapter id was read from a locals field that never
  // existed, so a chapter's own admin got 403 on all of these.
  for (const path of ["/admin/members", "/admin/roles", "/admin/design", "/admin/events"]) {
    const res = await page.goto(path);
    expect(res?.status(), `${path} should be reachable by a chapter admin`).toBe(200);
  }

  await context.close();
});

test("the chapter's name in the admin nav leads back to its home page", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/events");
  await page.click("header.site-header .site-title");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("h1")).toHaveText("DC Chapter");

  await context.close();
});

test("granting a role through the Roles form persists it", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/roles");
  await page.fill("#email", "neweditor@example.com");
  await page.selectOption("#role", "editor");
  await page.click('button[type="submit"]:has-text("Grant")');

  await page.goto("/admin/roles");
  const row = page.locator("tbody tr", { hasText: "neweditor@example.com" });
  await expect(row).toContainText("editor");

  await context.close();
});

test("revoking a role through the Roles form removes it", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/roles");
  await page.fill("#email", "temp-role@example.com");
  await page.selectOption("#role", "member");
  await page.click('button[type="submit"]:has-text("Grant")');

  await page.goto("/admin/roles");
  const row = page.locator("tbody tr", { hasText: "temp-role@example.com" });
  await expect(row).toHaveCount(1);
  await row.locator('button:has-text("Revoke")').click();

  await page.goto("/admin/roles");
  await expect(page.locator("tbody tr", { hasText: "temp-role@example.com" })).toHaveCount(0);

  await context.close();
});

test("removing someone from the Members page takes them out of the chapter, after asking", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/roles");
  await page.fill("#email", "temp-member@example.com");
  await page.selectOption("#role", "member");
  await page.click('button[type="submit"]:has-text("Grant")');

  await page.goto("/admin/members");
  const row = page.locator("tbody tr", { hasText: "temp-member@example.com" });
  await expect(row).toContainText("member");
  // Your own row offers no way to remove yourself.
  await expect(
    page.locator("tbody tr", { hasText: "admin@example.com" }).getByRole("link", { name: /^Remove/ }),
  ).toHaveCount(0);

  await row.getByRole("link", { name: /^Remove/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Remove from chapter" }).click();

  await expect(page.getByRole("status")).toHaveText("Removed from the chapter.");
  await expect(page.locator("tbody tr", { hasText: "temp-member@example.com" })).toHaveCount(0);

  await context.close();
});

test("saving the Design form updates the public home page", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/design");
  await page.fill("#description", "A brand new description for the DC chapter.");
  await page.selectOption("#themeAccentKey", "teal");
  await page.selectOption("#timezone", "America/Denver");
  await page.click('button[type="submit"]:has-text("Save changes")');

  await page.goto("/");
  await expect(page.locator("body")).toContainText("A brand new description for the DC chapter.");

  // The zone has no visible effect until the chapter has events, so check it
  // where it is stored rather than rendered.
  await page.goto("/admin/design");
  await expect(page.locator("#timezone")).toHaveValue("America/Denver");

  await context.close();
});

test("clearing a Design text field saves rather than silently failing", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/design");
  await page.fill("#description", "Temporary text");
  await page.click('button[type="submit"]:has-text("Save changes")');

  // An emptied field arrives as null from Astro's form parsing; the schema
  // has to tolerate that or the whole save is rejected with no feedback.
  await page.goto("/admin/design");
  await page.fill("#description", "");
  await page.click('button[type="submit"]:has-text("Save changes")');

  await page.goto("/admin/design");
  await expect(page.locator("#description")).toHaveValue("");

  await context.close();
});

/*
 * The Events page is now one field: which Google Calendar this chapter's
 * meetings live on. Setting a real one reaches calendar.google.com to check
 * it is publicly readable, which a browser test must not depend on — so what
 * is pinned here is everything around that fetch: who may edit the field, the
 * refusal of input that never gets as far as a fetch, and disconnecting,
 * which skips the check because there is nothing to verify. The fetch itself
 * is covered against a mocked one in tests/unit/google-calendar.spec.ts.
 */

test("a coordinator can edit the chapter's calendar field", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "coordinator@example.com");

  // chapter.events.calendar.edit rides with EVENT_MANAGEMENT, so the role
  // that holds no Design capability at all still owns this one field.
  await page.goto("/admin/events");
  await expect(page.locator("#googleCalendarUrl")).toHaveValue("dc-seed@group.calendar.google.com");

  await context.close();
});

test("the calendar is embedded read-only, with nothing to cancel", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "coordinator@example.com");

  await page.goto("/admin/events");

  const embed = page.locator("iframe.calendar-embed");
  await expect(embed).toHaveCount(1);
  expect(await embed.getAttribute("src")).toContain(
    `src=${encodeURIComponent("dc-seed@group.calendar.google.com")}`,
  );

  // These are Google's events, not ours: there is no per-event control to
  // offer and nothing here that writes to the events table.
  await expect(page.locator('button:has-text("Cancel event")')).toHaveCount(0);
  await expect(page.locator('button:has-text("Add event")')).toHaveCount(0);

  await context.close();
});

test("a link that isn't a calendar is refused before anything is stored", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "coordinator@example.com");

  await page.goto("/admin/events");
  await page.fill("#googleCalendarUrl", "https://example.com/not-a-calendar");
  await page.click('button[type="submit"]:has-text("Save")');

  // Rejected by the parser, so no fetch was attempted and the stored id is
  // untouched.
  await expect(page.locator('[role="alert"]')).toContainText("doesn't look like a Google Calendar");
  await page.goto("/admin/events");
  await expect(page.locator("#googleCalendarUrl")).toHaveValue("dc-seed@group.calendar.google.com");

  await context.close();
});

// Disconnecting a calendar is checked in form-saves.spec.ts instead, where
// the assertion that matters is made without navigating away first. Only one
// spec can do it: NYC's seeded calendar is the one chapter's nothing else
// reads, and setting one back would have to reach Google.
