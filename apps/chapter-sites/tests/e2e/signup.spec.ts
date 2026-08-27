import { test, expect } from "@playwright/test";
import { chapterContext, signupAs } from "./helpers";

test("signup on a chapter that doesn't require approval grants member access immediately", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await signupAs(page, "new-dc-member@example.com");
  await expect(page).toHaveURL(/\/admin/);

  await context.close();
});

test("signup on a chapter that requires approval lands on the pending page", async ({ browser }) => {
  const context = await chapterContext(browser, "sf");
  const page = await context.newPage();

  await signupAs(page, "new-sf-member@example.com");
  await expect(page).toHaveURL(/\/signup\/pending/);

  await context.close();
});

test("signup is not available when a chapter isn't accepting members", async ({ browser }) => {
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();

  const res = await page.goto("/signup");
  expect(res?.status()).toBe(404);

  await context.close();
});
