import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import {
  ALIGNMENT_STAMP_COOKIE,
  GLOBAL_ORIGIN,
  SESSION_COOKIE,
  WEBSITE_ORIGIN,
  SSO_HINT_COOKIE,
  chapterContext,
  loginAs,
  originFor,
  cookiesOn,
  accountMenu,
  logOut,
  cookieHeader,
  hostHeaderFor,
  LOOPBACK_ORIGIN,
  ROOT_DOMAIN,
} from "./helpers";

/**
 * Chapters take their sessions from the accounts host without anyone clicking
 * anything: each one compares its own stamp against the hint the accounts host
 * writes on every login and logout, and goes to ask when it's behind. See
 * packages/accounts' auth/alignment.ts and docs/auth.md.
 */

async function cookieNames(context: BrowserContext, slug: string): Promise<string[]> {
  return (await cookiesOn(context, slug)).map((c) => c.name);
}

async function isSignedInOn(page: Page, slug: string, email: string): Promise<boolean> {
  await page.goto(`${originFor(slug)}/settings`);
  return (
    page.url().startsWith(`${originFor(slug)}/settings`) &&
    (await accountMenu(page).allTextContents()).join(" ").includes(email)
  );
}

test("a chapter you've never visited signs you in from the accounts host", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  // No handoff link, no click: just the chapter's own URL.
  await page.goto(`${originFor("nyc")}/settings`);

  await expect(page).toHaveURL(`${originFor("nyc")}/settings`);
  await expect(page.locator("body")).toContainText("global@example.com");
  expect(await cookieNames(context, "nyc")).toContain(SESSION_COOKIE);

  // The hint is domain-wide; the stamp that records the alignment is not.
  expect(await cookieNames(context, "nyc")).toContain(SSO_HINT_COOKIE);
  expect(await cookieNames(context, "nyc")).toContain(ALIGNMENT_STAMP_COOKIE);
  expect(await cookieNames(context, "dc")).not.toContain(ALIGNMENT_STAMP_COOKIE);

  await context.close();
});

test("a visitor who has never signed in anywhere is left alone", async ({ browser }) => {
  // The reason the hint has to be a stamp rather than a flag: with no hint at
  // all there is nothing to sync, and public pages must not detour through the
  // accounts host for every anonymous reader and crawler.
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  const res = await page.goto("/");
  expect(res!.status()).toBe(200);
  await expect(page).toHaveURL(`${originFor("dc")}/`);
  expect(await cookieNames(context, "dc")).toHaveLength(0);

  await context.close();
});

test("a chapter you have no business in refuses you, once", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  // admin@example.com runs DC and holds nothing on SF.
  await page.goto(`${originFor("sf")}/`);

  await expect(page).toHaveURL(`${originFor("sf")}/`);
  expect(await cookieNames(context, "sf")).not.toContain(SESSION_COOKIE);
  // Stamped even though it was turned away — otherwise the next request would
  // bounce straight back out, forever.
  expect(await cookieNames(context, "sf")).toContain(ALIGNMENT_STAMP_COOKIE);

  // Still refused, still no loop, and DC is untouched.
  const again = await page.goto(`${originFor("sf")}/`);
  expect(again!.status()).toBe(200);
  expect(await isSignedInOn(page, "dc", "admin@example.com")).toBe(true);

  await context.close();
});

test("logging out of one chapter logs you out of all of them", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  // Collect sessions on two chapters by visiting them.
  expect(await isSignedInOn(page, "dc", "global@example.com")).toBe(true);
  expect(await isSignedInOn(page, "nyc", "global@example.com")).toBe(true);

  await page.goto(`${originFor("dc")}/settings`);
  await logOut(page);

  // The other chapter's cookie still exists, but the row behind it is gone —
  // so the next visit finds nothing, and alignment confirms it.
  await page.goto(`${originFor("nyc")}/settings`);
  await expect(page).toHaveURL(new RegExp(`^${GLOBAL_ORIGIN}/login`));

  // And so is the accounts host's own session.
  await page.goto(`${GLOBAL_ORIGIN}/`);
  await expect(page).toHaveURL(new RegExp(`^${GLOBAL_ORIGIN}/login`));

  await context.close();
});

test("a chapter's public pages carry the account menu, and log out from there", async ({ browser }) => {
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();
  await loginAs(page, "member-nyc@example.com");

  await page.goto(`${originFor("nyc")}/`);
  await expect(accountMenu(page)).toContainText("member-nyc@example.com");
  await logOut(page);

  await page.goto(`${GLOBAL_ORIGIN}/`);
  await expect(page).toHaveURL(new RegExp(`^${GLOBAL_ORIGIN}/login`));

  await context.close();
});

test("a page on the website can end the accounts host's session, as its static pages' Log out does", async ({
  browser,
}) => {
  // The website's static pages hold no session: their Log out posts to the accounts host's logout
  // from the page first (AccountMenu's logoutFirst). That request, made here as the page makes it,
  // with the browser's cookies, CORS and all, ends the session there. (The pages themselves ask an
  // accounts host baked in at build time, which this suite's test domain isn't.)
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "member-nyc@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/about`);
  expect(await postLogout(page)).toBe("sent");

  await page.goto(`${GLOBAL_ORIGIN}/`);
  await expect(page).toHaveURL(new RegExp(`^${GLOBAL_ORIGIN}/login`));

  await context.close();
});

/**
 * A page on another origin of the same site as the accounts host, so the browser sends the
 * session cookie with its requests there as it does the website's, and only the accounts host's
 * CORS answer stands between the page and the response. The website's dev server, under a name
 * that isn't the website's: its pages carry no CSP to stop the request leaving first, as the
 * chapters' do, and it's on this machine, as a page Playwright made up wouldn't be — Chromium
 * refuses that one's requests to a local server before CORS is asked anything.
 */
async function pageElsewhere(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  const elsewhere = new URL("/about", WEBSITE_ORIGIN);
  elsewhere.hostname = `elsewhere.${ROOT_DOMAIN}`;
  await page.goto(elsewhere.href);
  return page;
}

/** Asks what the website's header asks the accounts host: who is signed in. */
function askStatus(page: Page): Promise<unknown> {
  return page.evaluate(
    (url) =>
      fetch(url, { credentials: "include" }).then(
        (r) => r.json(),
        () => "refused",
      ),
    `${GLOBAL_ORIGIN}/api/auth/status`,
  );
}

/** Makes the request the website's Log out does: a credentialed JSON POST, asked about first. */
function postLogout(page: Page): Promise<string> {
  return page.evaluate(
    (url) =>
      fetch(url, {
        method: "POST",
        credentials: "include",
        redirect: "manual",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      }).then(
        () => "sent",
        () => "refused",
      ),
    `${GLOBAL_ORIGIN}/api/auth/logout`,
  );
}

test("only the website can read who is signed in from the accounts host", async ({ browser }) => {
  // Asked from the website first, so the refusal can't be the endpoint being down.
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "member-nyc@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/about`);
  expect(await askStatus(page)).toMatchObject({
    signedIn: true,
    account: { email: "member-nyc@example.com" },
  });

  expect(await askStatus(await pageElsewhere(context))).toBe("refused");

  await context.close();
});

test("only the website can end the accounts host's session from a page", async ({ browser }) => {
  // The accounts host says no to any origin but the website's when the browser asks, so the POST
  // is never sent. A failed fetch can't tell that from an error, so the session is checked too.
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "member-nyc@example.com");

  expect(await postLogout(await pageElsewhere(context))).toBe("refused");

  await page.goto(`${GLOBAL_ORIGIN}/account`);
  await expect(page).toHaveURL(`${GLOBAL_ORIGIN}/account`);

  await context.close();
});

test("a form posted to the accounts host's logout from another site ends nothing", async ({ browser }) => {
  // What a hostile page's <form> would send, cookie and all, made from Node: a browser won't let a
  // page choose its own Origin. Through the whole server, so Astro's own origin check is in it.
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "member-nyc@example.com");

  const res = await context.request.post(`${LOOPBACK_ORIGIN}/api/auth/logout`, {
    headers: {
      ...hostHeaderFor("accounts"),
      Cookie: await cookieHeader(context),
      Origin: "https://evil.example",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    data: "",
    maxRedirects: 0,
  });
  expect(res.status()).toBe(403);

  await page.goto(`${GLOBAL_ORIGIN}/account`);
  await expect(page).toHaveURL(`${GLOBAL_ORIGIN}/account`);

  await context.close();
});

test("alignment asks before handing a chapter to a different account", async ({ browser }) => {
  // The shared-browser case: this browser last used DC as one person, holds no
  // session there now, and the accounts host has since signed in as someone
  // else. Nothing was clicked on DC, so it has to ask.
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await loginAs(page, "admin@example.com");
  await page.goto(`${originFor("dc")}/settings`);
  await logOut(page);

  // A different person signs in on the accounts host.
  await page.goto(`${GLOBAL_ORIGIN}/login`);
  await loginAs(page, "editor@example.com");

  await page.goto(`${originFor("dc")}/settings`);
  await expect(page.locator("h1")).toHaveText("Confirm sign-in");
  await expect(page.locator(".card")).toContainText("editor@example.com");
  // The prompt has no session to name here, and must not fall back to the
  // remembered browser's owner: on a shared machine that hands whoever is
  // holding it the address of the person who used it last. Mirrors the
  // regression test in tests/integration/sso-handoff.spec.ts. Checked against
  // the whole page because the cancel link names them too, not just the card.
  await expect(page.locator("body")).not.toContainText("admin@example.com");
  expect(await cookieNames(context, "dc")).not.toContain(SESSION_COOKIE);

  // Confirming completes the same handoff, and the chapter is now theirs.
  await page.click('form[action="/api/auth/sso"] button[type="submit"]');
  expect(await cookieNames(context, "dc")).toContain(SESSION_COOKIE);
  await page.goto(`${originFor("dc")}/settings`);
  await expect(page.locator("body")).toContainText("editor@example.com");

  await context.close();
});
