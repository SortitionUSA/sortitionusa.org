import { test, expect } from "@playwright/test";
import { chapterContext, loginAs } from "./helpers";

test("an admin sees Roles, Design, and Events", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await loginAs(page, "admin@example.com");
  await page.goto("/admin");

  const nav = page.locator("nav");
  await expect(nav.locator('a[href="/admin/roles"]')).toBeVisible();
  await expect(nav.locator('a[href="/admin/design"]')).toBeVisible();
  await expect(nav.locator('a[href="/admin/events"]')).toBeVisible();

  await context.close();
});

test("a coordinator sees only Events", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await loginAs(page, "coordinator@example.com");
  await page.goto("/admin");

  const nav = page.locator("nav");
  await expect(nav.locator('a[href="/admin/roles"]')).toHaveCount(0);
  await expect(nav.locator('a[href="/admin/design"]')).toHaveCount(0);
  await expect(nav.locator('a[href="/admin/events"]')).toBeVisible();

  await context.close();
});

test("a coordinator cannot open the roles page directly", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await loginAs(page, "coordinator@example.com");
  const res = await page.goto("/admin/roles");
  expect(res?.status()).toBe(403);

  await context.close();
});

test("a member on a different chapter sees no admin sections", async ({ browser }) => {
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();

  await loginAs(page, "member-nyc@example.com");
  await page.goto("/admin");

  await expect(
    page.locator("text=Your account doesn't have any admin sections available yet."),
  ).toBeVisible();

  await context.close();
});
