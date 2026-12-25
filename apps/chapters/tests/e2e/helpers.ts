import {
  expect,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";

export const PORT = 8787;
export const ROOT_DOMAIN = "sortitionusa-test.localhost";

/**
 * Cookie names as the browser sees them, spelled out rather than imported:
 * the `__Host-` / `__Secure-` prefixes are load-bearing — a browser enforces
 * them — so pinning them at this tier is the point.
 */
export const SESSION_COOKIE = "__Host-session";
export const ALIGNMENT_STAMP_COOKIE = "__Host-sso_aligned";
export const SSO_HINT_COOKIE = "__Secure-sso_hint";
export const HANDOFF_NONCE_PREFIX = "__Secure-sso_handoff_nonce_";

/** The origin a tenant answers on under `wrangler dev` — see playwright.config.ts. */
export function originFor(slug: string): string {
  return `http://${slug}.${ROOT_DOMAIN}:${PORT}`;
}

/** The accounts host, which owns every login, signup and logout. */
export const GLOBAL_ORIGIN = originFor("accounts");

/**
 * The main website, where /join and the global admin are: on the bare test domain, a port of its
 * own (playwright.config.ts).
 */
export const WEBSITE_PORT = 8789;
export const WEBSITE_ORIGIN = `http://${ROOT_DOMAIN}:${WEBSITE_PORT}`;

/**
 * Playwright's request contexts run in Node, which, unlike the browser, may not
 * resolve names under `.localhost` — that's the system resolver's choice.
 * Node-side calls therefore go to loopback and name the tenant in a Host
 * header, exactly as the browser's own requests arrive at the Worker.
 */
export const LOOPBACK_ORIGIN = `http://127.0.0.1:${PORT}`;

export function hostHeaderFor(slug: string): Record<string, string> {
  return { Host: `${slug}.${ROOT_DOMAIN}:${PORT}` };
}

/**
 * Fetches a tenant URL from Node — for the cases a test needs the raw
 * response (headers, bytes, status) rather than a rendered page.
 *
 * The URL may be relative, in which case it's read as a path on `slug`. The
 * request goes to loopback with a Host header, and carries the browser
 * context's cookies by hand: Playwright's cookie jar matches on the request
 * URL, which is 127.0.0.1 here rather than the tenant it stands for.
 */
export async function fetchAsTenant(
  context: BrowserContext,
  slug: string,
  url: string,
  init: { headers?: Record<string, string>; maxRedirects?: number } = {},
) {
  const target = new URL(url, originFor(slug));
  return context.request.get(`${LOOPBACK_ORIGIN}${target.pathname}${target.search}`, {
    ...init,
    headers: { Host: target.host, Cookie: await cookieHeader(context, target.origin), ...init.headers },
  });
}

/**
 * A browser pinned to one tenant's origin, so relative paths in a test mean
 * that chapter and cookies scope themselves the way they do in production.
 * Navigating to another tenant's absolute URL from the same context is how the
 * cross-host flows get exercised.
 */
export function chapterContext(browser: Browser, slug: string): Promise<BrowserContext> {
  return browser.newContext({ baseURL: originFor(slug) });
}

/**
 * The cookies a tenant's host holds. Playwright's `context.cookies(url)` also
 * returns the main website's host-only cookies, set on the bare test domain,
 * for any subdomain of it, though a browser would never send them there.
 */
export async function cookiesOn(context: BrowserContext, slug: string) {
  const host = `${slug}.${ROOT_DOMAIN}`;
  return (await context.cookies(originFor(slug))).filter(
    (c) => c.domain === host || c.domain === `.${ROOT_DOMAIN}`,
  );
}

/**
 * `context.request`/`page.request` don't automatically attach the browser
 * context's cookie jar (at least for Secure cookies over this http://
 * baseURL) — build a Cookie header explicitly from the context's stored
 * cookies for API-style requests that need the session.
 */
export async function cookieHeader(context: BrowserContext, origin?: string): Promise<string> {
  // Given an origin, only the cookies a browser would send there: every host's session cookie
  // has the same name, and the server reads the first. Playwright's own lookup by URL also
  // returns the bare domain's host-only cookies for a subdomain, so the host is matched here.
  const host = origin && new URL(origin).hostname;
  const cookies = (await context.cookies()).filter(
    (c) => !host || c.domain === host || (c.domain.startsWith(".") && host.endsWith(c.domain)),
  );
  return cookies.map((c) => `${c.name}=${c.value}`).join("; ");
}

async function fetchDebugToken(request: APIRequestContext, email: string) {
  // Links are issued on the accounts host, and the caller may be pinned to a
  // chapter — so this is addressed there explicitly.
  const res = await request.get(`${LOOPBACK_ORIGIN}/api/test/last-token?email=${encodeURIComponent(email)}`, {
    headers: hostHeaderFor("accounts"),
  });
  if (!res.ok()) throw new Error(`No debug token found for ${email}`);
  const body = (await res.json()) as { token: string };
  return body.token;
}

/**
 * A browser that hasn't completed a login as this account before has to
 * confirm before any session is established (see src/pages/api/auth/verify.ts)
 * — so the first login in a fresh context lands on the confirmation page, and
 * later ones on the same context go straight through. Tests care about the
 * end state, not which of the two they got, so absorb the click here.
 */
export async function confirmSignInIfPrompted(page: Page): Promise<void> {
  const confirm = page.locator('form[action="/api/auth/verify"] button[type="submit"]');
  if ((await confirm.count()) > 0) await confirm.click();
}

/**
 * Signs in from wherever the page currently is. A chapter's /login redirects
 * to the accounts host, the form posts there, and verifying hands the browser
 * back to the chapter — so this walks the same path a person would and ends up
 * wherever that lands.
 */
export async function loginAs(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await loginFromHere(page, email);
}

/** Completes the login form the page is on, as loginAs does from /login. */
export async function loginFromHere(page: Page, email: string): Promise<void> {
  await page.fill("#email", email);
  await page.click('button[type="submit"]:not(.site-header *)');
  await page.waitForURL(/sent=1/);
  const token = await fetchDebugToken(page.request, email);
  await page.goto(`${GLOBAL_ORIGIN}/api/auth/verify?token=${encodeURIComponent(token)}`);
  await confirmSignInIfPrompted(page);
}

/**
 * Fills in the main website's /join from `from` — a chapter's /signup, or the accounts host's,
 * both of which lead there — and sends it. Someone signed in joins as their account, so the
 * address is left as it is for them.
 */
export async function submitSignup(
  page: Page,
  email: string,
  from = "/signup",
  { firstName = "Sam", lastName = "Signup", news = false } = {},
): Promise<void> {
  await page.goto(from);
  await page.waitForURL(/\/join/);
  await page.fill("#firstName", firstName);
  await page.fill("#lastName", lastName);
  // A bare `readonly` reads as "", so test for the attribute, not its value.
  if ((await page.locator("#email").getAttribute("readonly")) === null) await page.fill("#email", email);
  if (news) await page.check('input[name="news"]');
  await page.check('input[name="mission"]');
  await page.check('input[name="conduct"]');
  await page.getByRole("button", { name: "Sign up" }).click();
}

/** Follows the sign-in link /join mailed `email`, and lands wherever it returns to. */
export async function followSignInLink(page: Page, email: string): Promise<void> {
  const token = await fetchDebugToken(page.request, email);
  await page.goto(`${GLOBAL_ORIGIN}/api/auth/verify?token=${encodeURIComponent(token)}`);
  await confirmSignInIfPrompted(page);
}

/**
 * Joins as a new member, follows the emailed link that confirms the address, and skips the
 * questionnaire, as a person would: ends on the website's members' home, signed in there, and signed
 * in on any chapter as soon as it is opened (it aligns).
 */
export async function signupAs(page: Page, email: string, from = "/signup"): Promise<void> {
  await submitSignup(page, email, from);
  await page.waitForURL(/step=confirm/);
  await followSignInLink(page, email);
  await page.waitForURL(/step=welcome/);
  await page.getByRole("button", { name: "Skip" }).click();
  await page.waitForURL(/step=next/);
  await page.getByRole("link", { name: "Explore!" }).click();
  await page.waitForURL(`${WEBSITE_ORIGIN}/members`);
}

/**
 * Picks a value in an enhanced <select>.
 *
 * Tom Select leaves the original element in the DOM and writes back to it, so
 * a test *could* drive that instead — and would then pass whether or not the
 * enhancement works at all. This goes through the control a person uses.
 */
export async function chooseInCombobox(page: Page, selectId: string, label: string): Promise<void> {
  // Tom Select leaves the <select> where it is and inserts its own control as
  // the next sibling, so the original id is still how you find the pair.
  const wrapper = page.locator(`#${selectId} + .ts-wrapper`);
  await wrapper.locator(".ts-control").click();
  await wrapper.locator(".ts-dropdown .option", { hasText: label }).first().click();
}

/** Your account, on the main website, which signs you in by the accounts host's session. */
export async function openAccount(page: Page): Promise<void> {
  await page.goto(`${WEBSITE_ORIGIN}/account`);
  await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
}

/** The header's account menu: who is signed in, by name or address, and Log out. */
export function accountMenu(page: Page) {
  return page.locator(".account-menu");
}

/** Logs out from the header's account menu, as someone would. */
export async function logOut(page: Page): Promise<void> {
  await accountMenu(page).locator("summary").click();
  await accountMenu(page).getByRole("button", { name: "Log out" }).click();
}
