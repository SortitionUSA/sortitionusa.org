import { test, expect, type BrowserContext } from "@playwright/test";
import {
  WEBSITE_ORIGIN,
  HANDOFF_NONCE_PREFIX,
  ROOT_DOMAIN,
  SESSION_COOKIE,
  chapterContext,
  fetchAsTenant,
  loginAs,
  originFor,
  cookiesOn,
  accountMenu,
} from "./helpers";

/**
 * Every tenant has a real hostname here (see playwright.config.ts), so these
 * follow the handoff the way a browser does — across origins, with cookies
 * scoping themselves as they would in production.
 */

/**
 * Mints a handoff without following it, so the token can be replayed.
 *
 * The browser can't do this — it would follow the redirect and spend the token
 * on arrival, and Playwright's route interception doesn't see redirect hops.
 * So the mint happens Node-side, and the nonce cookie it sets is moved into
 * the browser by hand: half the credential lives in that cookie, and a real
 * redirect would have stored it.
 */
async function mintHandoff(context: BrowserContext, chapterId: string): Promise<string> {
  const res = await fetchAsTenant(context, "accounts", `/api/handoff/${chapterId}`, {
    maxRedirects: 0,
  });
  expect(res.status()).toBe(302);

  for (const header of res.headersArray()) {
    if (header.name.toLowerCase() !== "set-cookie") continue;
    const match = new RegExp(`^(${HANDOFF_NONCE_PREFIX}[^=]+)=([^;]*)`).exec(header.value);
    if (!match) continue;
    // Attributes and all: the browser applies the `__Secure-` rules to a
    // cookie set this way too, and rejects the whole call without them.
    await context.addCookies([
      {
        name: match[1]!,
        value: match[2]!,
        domain: `.${ROOT_DOMAIN}`,
        path: "/api/auth/sso",
        secure: true,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
  }

  const location = res.headers()["location"]!;
  expect(location).toContain("/api/auth/sso?");
  return new URL(location).searchParams.get("token")!;
}

function ssoUrl(slug: string, token: string): string {
  return `${originFor(slug)}/api/auth/sso?token=${encodeURIComponent(token)}&return=/settings`;
}

async function sessionCookies(context: BrowserContext, slug: string) {
  return (await cookiesOn(context, slug)).filter((c) => c.name === SESSION_COOKIE);
}

test("a global admin can jump from the chapter map into a chapter", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  // The global admin's "Manage" link, in DC's section of the website's chapter
  // map, is the whole flow: mint on the accounts host, cross to the chapter,
  // redeem, land signed in there.
  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters#DC`);
  await page.getByRole("link", { name: "Manage DC Chapter" }).click();

  await expect(page).toHaveURL(`${originFor("dc")}/settings`);
  await expect(accountMenu(page)).toContainText("global@example.com");

  // The session it established is the chapter's own, not the accounts host's.
  expect(await sessionCookies(context, "dc")).toHaveLength(1);

  await context.close();
});

test("a handoff token can only be used once", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  const token = await mintHandoff(context, "chapter-dc");
  await page.goto(ssoUrl("dc", token));
  await expect(page).toHaveURL(`${originFor("dc")}/settings`);

  await page.goto(ssoUrl("dc", token));
  await expect(page).toHaveURL(/error=invalid_handoff/);

  await context.close();
});

test("a handoff URL opened in a browser that never requested it logs nobody in", async ({ browser }) => {
  // The login-CSRF attempt: the attacker mints a handoff for their own
  // account, doesn't follow it, and gets someone else to open the URL.
  const attackerContext = await chapterContext(browser, "accounts");
  const attackerPage = await attackerContext.newPage();
  await loginAs(attackerPage, "global@example.com");
  const token = await mintHandoff(attackerContext, "chapter-dc");

  const victimContext = await chapterContext(browser, "dc");
  const victimPage = await victimContext.newPage();
  await victimPage.goto(ssoUrl("dc", token));

  await expect(victimPage).toHaveURL(/error=invalid_handoff/);
  expect(await sessionCookies(victimContext, "dc")).toHaveLength(0);

  // The attacker's own browser can still redeem it — rejecting the forced
  // click must not double as a way to burn other people's tokens.
  await attackerPage.goto(ssoUrl("dc", token));
  await expect(attackerPage).toHaveURL(`${originFor("dc")}/settings`);

  await attackerContext.close();
  await victimContext.close();
});
