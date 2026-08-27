import { test, expect } from "@playwright/test";
import { chapterContext, loginAs } from "./helpers";

test("existing user can log in via magic link", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await loginAs(page, "admin@example.com");
  await expect(page).toHaveURL(/\/admin/);
  await expect(page.locator("text=admin@example.com")).toBeVisible();

  await context.close();
});

test("unknown email does not create a session (no debug token issued)", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await page.goto("/login");
  await page.fill("#email", "nobody@example.com");
  await page.click('button[type="submit"]');
  await page.waitForURL(/sent=1/);

  const res = await page.request.get("/api/test/last-token?email=nobody@example.com&purpose=login");
  expect(res.status()).toBe(404);

  await context.close();
});

test("invalid token redirects to login with an error", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await page.goto("/api/auth/verify?token=not-a-real-token");
  await expect(page).toHaveURL(/error=invalid_token/);

  await context.close();
});
