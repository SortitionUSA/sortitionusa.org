import { test, expect } from "@playwright/test";
import { chapterContext, fetchAsTenant, loginAs } from "./helpers";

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
  for (const path of ["/admin/roles", "/admin/design", "/admin/events"]) {
    const res = await page.goto(path);
    expect(res?.status(), `${path} should be reachable by a chapter admin`).toBe(200);
  }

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

test("a coordinator can create an event and see it listed", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "coordinator@example.com");

  await page.goto("/admin/events");
  await page.fill("#title", "Monthly Assembly");
  await page.fill("#startDate", "2026-09-15");
  await page.selectOption("#startTime", "18:30");
  await page.selectOption("#recurrenceType", "monthly");
  await page.selectOption("#recurrencePattern", "date");
  await page.click('button[type="submit"]:has-text("Add event")');

  await page.goto("/admin/events");
  await expect(page.locator("body")).toContainText("Monthly Assembly");
  await expect(page.locator("body")).toContainText("Repeats monthly");

  await context.close();
});

test("a created event is downloadable as an .ics file", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "coordinator@example.com");

  await page.goto("/admin/events");
  await page.fill("#title", "One-off Town Hall");
  await page.fill("#startDate", "2026-10-08");
  await page.selectOption("#startTime", "19:00");
  await page.selectOption("#recurrenceType", "none");
  await page.click('button[type="submit"]:has-text("Add event")');

  await page.goto("/");
  const icsLink = page.locator('a[href*="/ics?date="]').first();
  await expect(icsLink).toBeVisible();

  const href = await icsLink.getAttribute("href");
  const res = await fetchAsTenant(context, "dc", href!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/calendar");
  expect(await res.text()).toContain("BEGIN:VEVENT");

  await context.close();
});

test("canceling an event removes it from the list", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "coordinator@example.com");

  await page.goto("/admin/events");
  await page.fill("#title", "Event To Cancel");
  await page.fill("#startDate", "2026-11-20");
  await page.selectOption("#startTime", "17:00");
  await page.selectOption("#recurrenceType", "none");
  await page.click('button[type="submit"]:has-text("Add event")');

  await page.goto("/admin/events");
  const card = page.locator(".card").filter({ hasText: "Event To Cancel" });
  await card.locator('button:has-text("Cancel event")').click();

  await page.goto("/admin/events");
  await expect(page.locator("body")).not.toContainText("Event To Cancel");

  await context.close();
});
