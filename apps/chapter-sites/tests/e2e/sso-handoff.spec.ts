import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { chapterContext, cookieHeader, loginAs } from "./helpers";

/**
 * The handoff is deliberately redeemable only by the browser that requested
 * it (see src/lib/auth/handoffNonce.ts), so the happy path has to run in a
 * single browser context and switch which tenant it's talking to — one
 * context per chapter would drop the nonce cookie along with everything else.
 *
 * Cross-subdomain session isolation is covered where it actually lives, in
 * the host-scoping of the sessions table (tests/integration/rbac-and-sessions
 * .spec.ts); under `wrangler dev` every tenant answers on one hostname, so a
 * browser here can't observe it either way.
 */
async function mintHandoff(page: Page, context: BrowserContext, chapterId: string): Promise<string> {
  const res = await page.request.get(`/api/handoff/${chapterId}`, {
    headers: { Cookie: await cookieHeader(context) },
    maxRedirects: 0,
  });
  expect(res.status()).toBe(302);
  const location = res.headers()["location"];
  expect(location).toContain("/api/auth/sso?token=");

  // page.request doesn't share this context's cookie jar for these Secure
  // cookies over the http:// baseURL (see cookieHeader()'s note), so the
  // nonce the minting response set has to be moved across by hand — the real
  // browser stores it from the redirect automatically.
  // The nonce cookie is named per target chapter so concurrent jumps don't
  // clobber each other, so match the prefix and carry the real name over.
  const match = res
    .headersArray()
    .filter((h) => h.name.toLowerCase() === "set-cookie")
    .flatMap((h) => h.value.split("\n"))
    .map((c) => /^(sso_handoff_nonce_[^=]+)=([^;]*)/.exec(c))
    .find((m): m is RegExpExecArray => m !== null);
  if (!match) throw new Error("minting response should set a handoff nonce cookie");
  await context.addCookies([
    { name: match[1]!, value: match[2]!, url: "http://127.0.0.1:8787/api/auth/sso" },
  ]);

  return new URL(location!).searchParams.get("token")!;
}

test("a global admin can SSO-jump from local admin into a chapter", async ({ browser }) => {
  const context = await chapterContext(browser, "local");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  const token = await mintHandoff(page, context, "chapter-dc");

  await context.setExtraHTTPHeaders({ "X-Dev-Chapter-Slug": "dc" });
  await page.goto(`/api/auth/sso?token=${encodeURIComponent(token)}`);
  await expect(page).toHaveURL(/\/admin/);
  await expect(page.locator("text=global@example.com")).toBeVisible();

  await context.close();
});

test("a handoff token can only be used once", async ({ browser }) => {
  const context = await chapterContext(browser, "local");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  const token = await mintHandoff(page, context, "chapter-dc");

  await context.setExtraHTTPHeaders({ "X-Dev-Chapter-Slug": "dc" });
  await page.goto(`/api/auth/sso?token=${encodeURIComponent(token)}`);
  await expect(page).toHaveURL(/\/admin/);

  await page.goto(`/api/auth/sso?token=${encodeURIComponent(token)}`);
  await expect(page).toHaveURL(/error=invalid_handoff/);

  await context.close();
});

test("a handoff URL opened in a browser that never requested it logs nobody in", async ({ browser }) => {
  // The login-CSRF attempt: the attacker mints a handoff for their own
  // account, doesn't follow it, and gets someone else to open the URL.
  const attackerContext = await chapterContext(browser, "local");
  const attackerPage = await attackerContext.newPage();
  await loginAs(attackerPage, "global@example.com");
  const token = await mintHandoff(attackerPage, attackerContext, "chapter-dc");

  const victimContext = await chapterContext(browser, "dc");
  const victimPage = await victimContext.newPage();
  await victimPage.goto(`/api/auth/sso?token=${encodeURIComponent(token)}`);

  await expect(victimPage).toHaveURL(/error=invalid_handoff/);
  const victimCookies = await victimContext.cookies();
  expect(victimCookies.filter((c) => c.name === "session")).toHaveLength(0);

  // The attacker's own browser can still redeem it — rejecting the forced
  // click must not double as a way to burn other people's tokens.
  await attackerContext.setExtraHTTPHeaders({ "X-Dev-Chapter-Slug": "dc" });
  await attackerPage.goto(`/api/auth/sso?token=${encodeURIComponent(token)}`);
  await expect(attackerPage).toHaveURL(/\/admin/);

  await attackerContext.close();
  await victimContext.close();
});
