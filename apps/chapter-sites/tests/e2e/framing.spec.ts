import { test, expect } from "@playwright/test";
import { GLOBAL_ORIGIN, LOOPBACK_ORIGIN, chapterContext, hostHeaderFor, loginAs } from "./helpers";

/**
 * Framing policy is applied at one choke point in src/middleware.ts, so these
 * check the real Worker's responses rather than the helper in isolation —
 * that's the only way to catch a route that bypasses the wrapper.
 */

// Scoped to routed responses on purpose: Astro's own origin-check 403 and its
// framework error pages are produced ahead of our middleware and don't carry
// the header. See the note in src/middleware.ts.
test("routed pages deny cross-origin framing", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  for (const path of ["/", "/login", "/signup"]) {
    const res = await page.goto(path);
    expect(res, `${path} should respond`).toBeTruthy();
    expect(res!.headers()["content-security-policy"], path).toContain("frame-ancestors 'self'");
    expect(res!.headers()["x-frame-options"], path).toBe("SAMEORIGIN");
  }

  // Authenticated pages too — these are the ones worth clickjacking.
  await loginAs(page, "admin@example.com");
  const adminRes = await page.goto("/admin");
  expect(adminRes!.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");

  await context.close();
});

test("the account-switch confirmation keeps its stricter 'none' policy", async ({ browser }) => {
  // The middleware must not flatten a route's own stricter header back to the
  // app-wide default.
  const attackerContext = await chapterContext(browser, "dc");
  const attackerPage = await attackerContext.newPage();
  await attackerPage.goto("/login");
  await attackerPage.fill("#email", "coordinator@example.com");
  await attackerPage.click('button[type="submit"]');
  await attackerPage.waitForURL(/sent=1/);
  const tokenRes = await attackerPage.request.get(
    `${LOOPBACK_ORIGIN}/api/test/last-token?email=coordinator%40example.com&purpose=login`,
    { headers: hostHeaderFor("local") },
  );
  const { token } = (await tokenRes.json()) as { token: string };

  const victimContext = await chapterContext(browser, "dc");
  const victimPage = await victimContext.newPage();
  await loginAs(victimPage, "admin@example.com");

  const res = await victimPage.goto(`${GLOBAL_ORIGIN}/api/auth/verify?token=${encodeURIComponent(token)}`);
  await expect(victimPage.locator("h1")).toHaveText("Confirm sign-in");
  const csp = res!.headers()["content-security-policy"];
  expect(csp).toContain("frame-ancestors 'none'");
  // It replaces the app-wide policy rather than adding to it, so it has to
  // carry its own floor as well — see src/lib/auth/accountSwitch.ts.
  expect(csp).toContain("default-src 'none'");
  expect(res!.headers()["x-frame-options"]).toBe("DENY");

  await attackerContext.close();
  await victimContext.close();
});
