import { test, expect } from "@playwright/test";
import { GLOBAL_ORIGIN, chapterContext, loginAs } from "./helpers";

/**
 * The login page fills in the address this browser last logged in as, so the
 * page is one a cache or another origin must never be handed. The framing
 * policy is what keeps /login out of an iframe; these pin the rest.
 */

test("a returning browser finds its address on the login page, and a new one doesn't", async ({
  browser,
}) => {
  const fresh = await chapterContext(browser, "dc");
  const freshPage = await fresh.newPage();
  await freshPage.goto(`${GLOBAL_ORIGIN}/login`);
  await expect(freshPage.locator("#email")).toHaveValue("");

  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto(`${GLOBAL_ORIGIN}/login`);
  await expect(page.locator("#email")).toHaveValue("admin@example.com");
});

test("the login page cannot be cached or loaded by another origin", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  const response = await page.goto(`${GLOBAL_ORIGIN}/login`);
  const headers = response!.headers();
  expect(headers["cache-control"]).toBe("private, no-store");
  expect(headers["cross-origin-resource-policy"]).toBe("same-origin");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'self'");
  expect(headers["x-frame-options"]).toBe("SAMEORIGIN");
});

test("the embed's sign-in form does not borrow the remembered address", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");
  await page.context().clearCookies({ name: "__Host-session" });

  await page.goto(`${GLOBAL_ORIGIN}/embed/chapters?chapter=nyc`);
  await expect(page.locator("[data-embed-email]")).toHaveValue("");
});
