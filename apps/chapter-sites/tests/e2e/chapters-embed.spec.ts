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
 * The parent's script is the same shape as the one the Members Area page
 * carries: it waits for the frame to say it's ready, answers with the
 * member's email, and sizes the frame to the height it reports.
 */
const EMBED_URL = `${GLOBAL_ORIGIN}/embed/chapters`;
const ORGANIZATION_SITE = `https://${ROOT_DOMAIN}`;

function parentPage(email: string): string {
  return `<!doctype html>
<html>
  <body>
    <iframe id="chapters" src="${EMBED_URL}" style="width: 100%; border: 0"></iframe>
    <script>
      window.__heights = [];
      const frame = document.getElementById("chapters");
      window.addEventListener("message", (event) => {
        if (event.origin !== "${GLOBAL_ORIGIN}" || event.source !== frame.contentWindow) return;
        if (event.data?.type === "sortition-embed:ready") {
          frame.contentWindow.postMessage(
            { type: "sortition-embed:member", email: ${JSON.stringify(email)} },
            "${GLOBAL_ORIGIN}",
          );
        }
        if (event.data?.type === "sortition-embed:height") {
          window.__heights.push(event.data.height);
          frame.style.height = event.data.height + "px";
        }
      });
    </script>
  </body>
</html>`;
}

async function serveParent(context: BrowserContext, origin: string, email: string): Promise<void> {
  await context.route(`${origin}/**`, (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: parentPage(email) }),
  );
}

async function openParent(page: Page, origin: string): Promise<void> {
  await page.goto(`${origin}/members`);
}

test("the organization's site frames it, and the member's email fills in the sign-in", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "local");
  await serveParent(context, ORGANIZATION_SITE, "admin@example.com");
  const page = await context.newPage();
  await openParent(page, ORGANIZATION_SITE);

  const frame = page.frameLocator("#chapters");
  await expect(frame.getByRole("heading", { level: 1, name: "Local chapters" })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __heights: number[] }).__heights.length))
    .toBeGreaterThan(0);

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

  const issued = await page.request.get(
    `${LOOPBACK_ORIGIN}/api/test/last-token?email=admin%40example.com&purpose=login`,
    { headers: hostHeaderFor("local") },
  );
  expect(issued.ok()).toBe(true);

  await context.close();
});

test("never overwrites an address the visitor has started typing", async ({ browser }) => {
  const context = await chapterContext(browser, "local");
  await serveParent(context, ORGANIZATION_SITE, "parent@example.com");
  const page = await context.newPage();
  await openParent(page, ORGANIZATION_SITE);

  const frame = page.frameLocator("#chapters");
  await frame.locator(".chapter-list a", { hasText: "NYC Chapter" }).click();
  const field = frame.locator("#embed-email");
  await expect(field).toHaveValue("parent@example.com");
  await field.fill("typed@example.com");

  // The parent answering again — late, or because it reloaded its member.
  await page.evaluate(() => {
    const iframe = document.getElementById("chapters") as HTMLIFrameElement;
    iframe.contentWindow?.postMessage({ type: "sortition-embed:member", email: "late@example.com" }, "*");
  });
  await expect(field).toHaveValue("typed@example.com");

  await context.close();
});

test("carries the visitor's session into the frame, since the parent is same-site", async ({ browser }) => {
  const context = await chapterContext(browser, "local");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await serveParent(context, ORGANIZATION_SITE, "admin@example.com");
  await openParent(page, ORGANIZATION_SITE);

  const frame = page.frameLocator("#chapters");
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
  const context = await chapterContext(browser, "local");
  const elsewhere = "https://elsewhere.example";
  await serveParent(context, elsewhere, "admin@example.com");
  const page = await context.newPage();

  const blocked = page.waitForEvent("console", (message) => message.text().includes("frame-ancestors"));
  await openParent(page, elsewhere);
  await blocked;

  const embed = page.frames().find((frame) => frame !== page.mainFrame());
  expect(await embed?.locator("h1").count()).toBe(0);

  await context.close();
});
