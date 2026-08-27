import type { APIRequestContext, Browser, BrowserContext, Page } from "@playwright/test";

export function chapterContext(browser: Browser, slug: string): Promise<BrowserContext> {
  return browser.newContext({ extraHTTPHeaders: { "X-Dev-Chapter-Slug": slug } });
}

/**
 * `context.request`/`page.request` don't automatically attach the browser
 * context's cookie jar (at least for Secure cookies over this http://
 * baseURL) — build a Cookie header explicitly from the context's stored
 * cookies for API-style requests that need the session.
 */
export async function cookieHeader(context: BrowserContext): Promise<string> {
  const cookies = await context.cookies();
  return cookies.map((c) => `${c.name}=${c.value}`).join("; ");
}

async function fetchDebugToken(request: APIRequestContext, email: string, purpose: "login" | "signup") {
  const res = await request.get(`/api/test/last-token?email=${encodeURIComponent(email)}&purpose=${purpose}`);
  if (!res.ok()) throw new Error(`No debug token found for ${email}/${purpose}`);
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

export async function loginAs(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.fill("#email", email);
  await page.click('button[type="submit"]');
  await page.waitForURL(/sent=1/);
  const token = await fetchDebugToken(page.request, email, "login");
  await page.goto(`/api/auth/verify?token=${encodeURIComponent(token)}`);
  await confirmSignInIfPrompted(page);
}

export async function signupAs(page: Page, email: string): Promise<void> {
  await page.goto("/signup");
  await page.fill("#email", email);
  await page.click('button[type="submit"]');
  await page.waitForURL(/sent=1/);
  const token = await fetchDebugToken(page.request, email, "signup");
  await page.goto(`/api/auth/verify?token=${encodeURIComponent(token)}`);
  await confirmSignInIfPrompted(page);
}
