import { test, expect } from "@playwright/test";
import {
  GLOBAL_ORIGIN,
  LOOPBACK_ORIGIN,
  SESSION_COOKIE,
  WEBSITE_ORIGIN,
  chapterContext,
  hostHeaderFor,
  loginAs,
  loginFromHere,
  originFor,
  cookiesOn,
  accountMenu,
  logOut,
} from "./helpers";

/**
 * Logging in starts on a chapter and finishes there, but every step in
 * between happens on the accounts host: the chapter's /login is a redirect, the
 * form and the link both belong to local.*, and verifying hands the browser
 * back with a handoff (docs/auth.md).
 */

function verifyUrl(token: string): string {
  return `${GLOBAL_ORIGIN}/api/auth/verify?token=${encodeURIComponent(token)}`;
}

async function debugToken(page: import("@playwright/test").Page, email: string): Promise<string> {
  const res = await page.request.get(
    `${LOOPBACK_ORIGIN}/api/test/last-token?email=${encodeURIComponent(email)}`,
    { headers: hostHeaderFor("accounts") },
  );
  return ((await res.json()) as { token: string }).token;
}

test("logging in from a chapter goes through the accounts host and comes back", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await page.goto("/login");
  // The form is on the accounts host, and it knows which chapter asked.
  await expect(page).toHaveURL(`${GLOBAL_ORIGIN}/login?chapter=dc&return=%2F`);
  await expect(page.locator("h1")).toContainText("DC Chapter");

  await loginAs(page, "admin@example.com");

  // Back on the chapter, signed in there.
  await expect(page).toHaveURL(`${originFor("dc")}/`);
  await page.goto("/settings");
  await expect(accountMenu(page)).toContainText("admin@example.com");

  const cookies = await cookiesOn(context, "dc");
  expect(cookies.filter((c) => c.name === SESSION_COOKIE)).toHaveLength(1);

  await context.close();
});

test("unknown email does not create a session (no debug token issued)", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await page.goto("/login");
  await page.fill("#email", "nobody@example.com");
  await page.click('button[type="submit"]:not(.site-header *)');
  await page.waitForURL(/sent=1/);

  const res = await page.request.get(`${LOOPBACK_ORIGIN}/api/test/last-token?email=nobody@example.com`, {
    headers: hostHeaderFor("accounts"),
  });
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
  await attackerPage.fill("#email", "editor@example.com");
  await attackerPage.click('button[type="submit"]:not(.site-header *)');
  await attackerPage.waitForURL(/sent=1/);
  const token = await debugToken(attackerPage, "editor@example.com");

  const victimContext = await chapterContext(browser, "dc");
  const victimPage = await victimContext.newPage();
  await loginAs(victimPage, "admin@example.com");

  await victimPage.goto(verifyUrl(token));
  await expect(victimPage.locator("h1")).toHaveText("Confirm sign-in");
  await expect(victimPage.locator(".card")).toContainText("admin@example.com");
  await expect(victimPage.locator(".card")).toContainText("editor@example.com");

  // Nothing was swapped, and the token wasn't spent.
  await victimPage.goto(`${originFor("dc")}/settings`);
  await expect(accountMenu(victimPage)).toContainText("admin@example.com");

  // Confirming does go through — the POST it submits is same-origin, so
  // Astro's checkOrigin lets it past, and the redirect it answers with is one
  // form-action allows (our own tenants).
  await victimPage.goto(verifyUrl(token));
  await victimPage.click('button[type="submit"]:not(.site-header *)');

  // And the chapter asks a second time, on its own account: the visitor
  // consented to being editor@example.com on the accounts host, which says nothing
  // about replacing the admin session this chapter is still holding.
  await expect(victimPage).toHaveURL(new RegExp(`^${originFor("dc")}/api/auth/sso`));
  await expect(victimPage.locator("h1")).toHaveText("Confirm sign-in");
  await expect(victimPage.locator(".card")).toContainText("admin@example.com");
  await victimPage.click('form[action="/api/auth/sso"] button[type="submit"]');

  await victimPage.goto(`${originFor("dc")}/settings`);
  await expect(victimPage.locator("body")).toContainText("editor@example.com");

  await attackerContext.close();
  await victimContext.close();
});

test("a first login confirms, and a later one on the same browser doesn't", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  // First time this browser has ever redeemed a link for this account: it has
  // nothing to show it belongs to admin@example.com, so it has to be asked.
  await page.goto("/login");
  await page.fill("#email", "admin@example.com");
  await page.click('button[type="submit"]:not(.site-header *)');
  await page.waitForURL(/sent=1/);
  await page.goto(verifyUrl(await debugToken(page, "admin@example.com")));
  await expect(page.locator("h1")).toHaveText("Confirm sign-in");
  await page.click('form[action="/api/auth/verify"] button[type="submit"]');
  await expect(page).toHaveURL(`${originFor("dc")}/`);

  // Log out, then log back in on the same browser. The remembered marker
  // survives logout by design, so this one goes straight through.
  await page.goto("/settings");
  await logOut(page);
  await page.goto(`${originFor("dc")}/login`);
  await page.fill("#email", "admin@example.com");
  await page.click('button[type="submit"]:not(.site-header *)');
  await page.waitForURL(/sent=1/);
  await page.goto(verifyUrl(await debugToken(page, "admin@example.com")));
  await expect(page).toHaveURL(`${originFor("dc")}/`);
  await page.goto("/settings");
  await expect(accountMenu(page)).toContainText("admin@example.com");

  await context.close();
});

test("invalid token redirects to login with an error", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await page.goto(verifyUrl("not-a-real-token"));
  await expect(page).toHaveURL(/error=invalid_token/);

  await context.close();
});

test("logging in from a page of the website comes back to it", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();

  await page.goto(`${WEBSITE_ORIGIN}/about`);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Login" }).click();
  await loginFromHere(page, "editor@example.com");
  await expect(page).toHaveURL(new RegExp(`^${WEBSITE_ORIGIN}/about/?$`));

  await context.close();
});

test("a member logging in from a chapter they aren't in goes back to it, or past one that is closed", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "sf");
  const page = await context.newPage();

  await loginAs(page, "editor@example.com");
  await expect(page).toHaveURL(`${originFor("sf")}/`);
  await expect(page.getByRole("link", { name: "Join", exact: true })).toBeVisible();

  // Signed in by now: a members-only chapter, taking no members, sends them to log in, and the
  // accounts host on from there rather than back to it.
  await page.goto(`${originFor("nyc")}/`);
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/members`);
  // And a public one's closed page, to its home.
  await page.goto(`${originFor("sf")}/members`);
  await expect(page).toHaveURL(`${originFor("sf")}/`);

  await context.close();
});
