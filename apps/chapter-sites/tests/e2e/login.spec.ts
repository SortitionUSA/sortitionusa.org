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

test("a login link opened by an already-signed-in visitor asks before switching accounts", async ({
  browser,
}) => {
  // The login-CSRF attempt: an attacker requests a link for their own
  // account, never follows it, and gets a signed-in victim to open the URL.
  const attackerContext = await chapterContext(browser, "dc");
  const attackerPage = await attackerContext.newPage();
  await attackerPage.goto("/login");
  await attackerPage.fill("#email", "coordinator@example.com");
  await attackerPage.click('button[type="submit"]');
  await attackerPage.waitForURL(/sent=1/);
  const tokenRes = await attackerPage.request.get(
    "/api/test/last-token?email=coordinator%40example.com&purpose=login",
  );
  const { token } = (await tokenRes.json()) as { token: string };

  const victimContext = await chapterContext(browser, "dc");
  const victimPage = await victimContext.newPage();
  await loginAs(victimPage, "admin@example.com");

  const linkUrl = `/api/auth/verify?token=${encodeURIComponent(token)}`;
  await victimPage.goto(linkUrl);
  await expect(victimPage.locator("h1")).toHaveText("Confirm sign-in");
  await expect(victimPage.locator(".card")).toContainText("admin@example.com");
  await expect(victimPage.locator(".card")).toContainText("coordinator@example.com");

  // Nothing was swapped, and the token wasn't spent.
  await victimPage.goto("/admin");
  await expect(victimPage.locator("text=admin@example.com")).toBeVisible();

  // Confirming does go through — the POST it submits is same-origin, so
  // Astro's checkOrigin lets it past.
  await victimPage.goto(linkUrl);
  await victimPage.click('button[type="submit"]');
  await expect(victimPage).toHaveURL(/\/admin/);
  await expect(victimPage.locator("text=coordinator@example.com")).toBeVisible();

  await attackerContext.close();
  await victimContext.close();
});

test("invalid token redirects to login with an error", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await page.goto("/api/auth/verify?token=not-a-real-token");
  await expect(page).toHaveURL(/error=invalid_token/);

  await context.close();
});
