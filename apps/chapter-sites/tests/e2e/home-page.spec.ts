import { test, expect } from "@playwright/test";
import { chapterContext, loginAs } from "./helpers";

test("a public chapter's home page is visible to anonymous visitors", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await page.goto("/");
  await expect(page.locator("h1")).toContainText("DC Chapter");

  await context.close();
});

test("a members-only chapter redirects anonymous visitors to login", async ({ browser }) => {
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();

  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);

  await context.close();
});

test("a members-only chapter is visible to its own members", async ({ browser }) => {
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();

  await loginAs(page, "member-nyc@example.com");
  await page.goto("/");
  await expect(page.locator("h1")).toContainText("NYC Chapter");

  await context.close();
});

test("an unknown subdomain shows the tenant-unavailable page", async ({ browser }) => {
  const context = await chapterContext(browser, "does-not-exist");
  const page = await context.newPage();

  await page.goto("/");
  await expect(page.locator("h1")).toContainText("This site isn't available");

  await context.close();
});
