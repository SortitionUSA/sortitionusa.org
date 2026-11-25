import { readFileSync } from "node:fs";
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import {
  GLOBAL_ORIGIN,
  LOOPBACK_ORIGIN,
  ROOT_DOMAIN,
  chapterContext,
  hostHeaderFor,
  loginAs,
} from "./helpers";

/**
 * The embed only does anything inside a frame on the organization's site,
 * and both halves of that — whether the browser lets it be framed, and
 * whether the session crosses into the frame — are the browser's decisions.
 * So this stands up a page at the root domain, where Squarespace would be,
 * by answering its requests from here.
 *
 * The parent page is the snippet from docs/squarespace-embed.md, read out of
 * the doc rather than copied, so the code someone pastes into Squarespace is
 * the code these tests run. Only its production origin is swapped for the
 * dev server's.
 */
const EMBED_URL = `${GLOBAL_ORIGIN}/embed/chapters`;
const ORGANIZATION_SITE = `https://${ROOT_DOMAIN}`;

function documentedSnippet(): string {
  const doc = readFileSync(new URL("../../docs/squarespace-embed.md", import.meta.url), "utf8");
  const section = doc.slice(doc.indexOf("## The Squarespace side"));
  const snippet = /```html\n([\s\S]*?)```/.exec(section)?.[1];
  if (!snippet) throw new Error("No html snippet under 'The Squarespace side' in docs/squarespace-embed.md");
  return snippet.replaceAll("https://chapters.sortitionusa.org", GLOBAL_ORIGIN);
}

/** What Squarespace's reauthenticate dialog carries, reduced to the one block the snippet reads. */
function reauthenticatePage(email: string): string {
  const data = JSON.stringify({ accountEmailAddress: email });
  return `<!doctype html><script type="application/json" id="bootstrap-data">${data}</script>`;
}

async function serveParent(context: BrowserContext, origin: string, email: string): Promise<void> {
  const snippet = documentedSnippet();
  await context.route(`${origin}/members`, (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: `<!doctype html><body>${snippet}</body>` }),
  );
  await context.route(`${origin}/account/frame/login/reauthenticate`, (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: reauthenticatePage(email) }),
  );
}

async function openParent(page: Page, origin: string): Promise<void> {
  await page.goto(`${origin}/members`);
}

test("the organization's site frames it, and the member's email fills in the sign-in", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "chapters");
  await serveParent(context, ORGANIZATION_SITE, "admin@example.com");
  const page = await context.newPage();
  await openParent(page, ORGANIZATION_SITE);

  const frame = page.frameLocator("#sortition-chapters");
  await expect(frame.getByRole("heading", { level: 1, name: "Local chapters" })).toBeVisible();
  // Shown once it said it was ready, and sized to what it reported.
  const iframe = page.locator("#sortition-chapters");
  await expect(iframe).toBeVisible();
  await expect.poll(() => iframe.evaluate((el: HTMLElement) => el.style.height)).toMatch(/^[1-9]\d*px$/);

  // A public chapter leaves the frame; a members-only one opens the sign-in
  // panel inside it, because the login page can't be framed.
  await expect(frame.locator(".chapter-list a", { hasText: "DC Chapter" })).toHaveAttribute("target", "_top");
  await frame.locator(".chapter-list a", { hasText: "NYC Chapter" }).click();

  const email = frame.locator("#embed-email");
  await expect(email).toHaveValue("admin@example.com");
  // NYC isn't accepting members, so there is nothing to sign up for.
  await expect(frame.getByRole("button", { name: "Sign up" })).toHaveCount(0);

  await frame.getByRole("button", { name: "Email me a link" }).click();
  await expect(frame.getByText("Check your email for a link to NYC Chapter")).toBeVisible();
  // Two pages later, each of which said it was leaving and the next ready.
  await expect(iframe).toBeVisible();

  const issued = await page.request.get(
    `${LOOPBACK_ORIGIN}/api/test/last-token?email=admin%40example.com&purpose=login`,
    { headers: hostHeaderFor("chapters") },
  );
  expect(issued.ok()).toBe(true);

  await context.close();
});

test("never overwrites an address the visitor has started typing", async ({ browser }) => {
  const context = await chapterContext(browser, "chapters");
  await serveParent(context, ORGANIZATION_SITE, "parent@example.com");
  const page = await context.newPage();
  await openParent(page, ORGANIZATION_SITE);

  const frame = page.frameLocator("#sortition-chapters");
  await frame.locator(".chapter-list a", { hasText: "NYC Chapter" }).click();
  const field = frame.locator("#embed-email");
  await expect(field).toHaveValue("parent@example.com");
  await field.fill("typed@example.com");

  // The parent answering again — late, or because it reloaded its member.
  await page.evaluate(() => {
    const iframe = document.getElementById("sortition-chapters") as HTMLIFrameElement;
    iframe.contentWindow?.postMessage({ type: "sortition-embed:member", email: "late@example.com" }, "*");
  });
  await expect(field).toHaveValue("typed@example.com");

  await context.close();
});

test("carries the visitor's session into the frame, since the parent is same-site", async ({ browser }) => {
  const context = await chapterContext(browser, "chapters");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await serveParent(context, ORGANIZATION_SITE, "admin@example.com");
  await openParent(page, ORGANIZATION_SITE);

  const frame = page.frameLocator("#sortition-chapters");
  await expect(frame.getByText("Logged in as admin@example.com")).toBeVisible();
  // Signed in, every chapter leaves the frame: a members-only one is the
  // chapter's own gate to answer.
  await expect(frame.locator(".chapter-list a", { hasText: "NYC Chapter" })).toHaveAttribute(
    "target",
    "_top",
  );

  await context.close();
});

test("refuses to render inside any other site", async ({ browser }) => {
  const context = await chapterContext(browser, "chapters");
  const elsewhere = "https://elsewhere.example";
  await serveParent(context, elsewhere, "admin@example.com");
  const page = await context.newPage();

  const blocked = page.waitForEvent("console", (message) => message.text().includes("frame-ancestors"));
  await openParent(page, elsewhere);
  await blocked;

  const embed = page.frames().find((frame) => frame !== page.mainFrame());
  expect(await embed?.locator("h1").count()).toBe(0);
  // The parent's own script never hears from it, so never shows it.
  await expect(page.locator("#sortition-chapters")).toBeHidden();

  await context.close();
});

test("the snippet never shows a frame that fails to load", async ({ browser }) => {
  const context = await chapterContext(browser, "chapters");
  await serveParent(context, ORGANIZATION_SITE, "admin@example.com");
  await context.route(EMBED_URL, (route) =>
    route.fulfill({ status: 500, contentType: "text/html", body: "<h1>Internal Server Error</h1>" }),
  );
  const page = await context.newPage();
  await openParent(page, ORGANIZATION_SITE);

  const iframe = page.locator("#sortition-chapters");
  // The error page is there, as far as the browser is concerned — and unseen.
  await expect(page.frameLocator("#sortition-chapters").getByText("Internal Server Error")).toHaveCount(1);
  await expect(iframe).toBeHidden();

  await context.close();
});

test("the snippet hides a frame that fails partway through", async ({ browser }) => {
  const context = await chapterContext(browser, "chapters");
  await serveParent(context, ORGANIZATION_SITE, "admin@example.com");
  const page = await context.newPage();
  await openParent(page, ORGANIZATION_SITE);

  const iframe = page.locator("#sortition-chapters");
  await expect(iframe).toBeVisible();

  // The sign-in panel is a navigation inside the frame; make that one fail.
  await context.route(`${EMBED_URL}?chapter=nyc`, (route) =>
    route.fulfill({ status: 502, contentType: "text/html", body: "<h1>Bad Gateway</h1>" }),
  );
  await page
    .frameLocator("#sortition-chapters")
    .locator(".chapter-list a", { hasText: "NYC Chapter" })
    .click();

  await expect(iframe).toBeHidden();

  await context.close();
});
