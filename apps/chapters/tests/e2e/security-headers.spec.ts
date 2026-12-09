import { test, expect, type Page } from "@playwright/test";
import { WEBSITE_ORIGIN, chapterContext, loginAs } from "./helpers";

/**
 * What makes the CSP enforceable is a property of the pages themselves: no
 * inline script, and no inline <style> element. That's easy to break by
 * accident — an `is:inline` script, a `set:html` into a <style>, or flipping
 * build.inlineStylesheets back to "auto" all reintroduce one — and the page
 * keeps working locally while the browser silently blocks it in production.
 * Only a browser can tell you, so these listen for its own violation events.
 *
 * The header text itself needs no browser and is checked in
 * tests/integration/security-headers.spec.ts, which drives the same middleware
 * wrapper that applies it — all but its dev-only exemption, which only a build
 * can show is absent (below).
 */

/** Collects `securitypolicyviolation` events fired by the page. */
async function watchCspViolations(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const violations: string[] = [];
    (window as unknown as { __cspViolations: string[] }).__cspViolations = violations;
    document.addEventListener("securitypolicyviolation", (event) => {
      violations.push(`${event.effectiveDirective || event.violatedDirective}: ${event.blockedURI}`);
    });
  });
}

function cspViolations(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __cspViolations: string[] }).__cspViolations);
}

// The middleware admits inline <style> under `astro dev` alone (src/middleware.ts). This suite
// runs against a build, the only place that can show the exemption never ships.
test("a build's style-src admits no inline <style>", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  const response = await page.goto("/");
  const csp = (await response?.headerValue("content-security-policy")) ?? "";
  expect(csp).toMatch(/style-src 'self' https:\/\/fonts\.googleapis\.com;/);

  await context.close();
});

test("no page trips its own CSP, including the rich-text editor", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await watchCspViolations(page);
  await loginAs(page, "admin@example.com");

  for (const path of ["/", "/login", "/location", "/admin", "/admin/events"]) {
    await page.goto(path);
    expect(await cspViolations(page), path).toEqual([]);
  }

  // The editor is the only page with a bundled client script, and ProseMirror
  // writes style attributes as you type — the case style-src-attr covers.
  await page.goto("/admin/design");
  const editor = page.locator(".ProseMirror");
  await expect(editor).toBeVisible();
  await editor.click();
  await editor.pressSequentially("CSP check");
  await page.click('.rich-text-toolbar button[title="Heading 2"]');
  expect(await cspViolations(page), "/admin/design").toEqual([]);

  await context.close();
});

test("the accounts host and the global admin are covered too", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await watchCspViolations(page);
  await loginAs(page, "global@example.com");

  for (const url of [
    "/",
    "/account",
    `${WEBSITE_ORIGIN}/admin`,
    `${WEBSITE_ORIGIN}/admin/chapters`,
    `${WEBSITE_ORIGIN}/admin/roles`,
    `${WEBSITE_ORIGIN}/admin/members`,
  ]) {
    await page.goto(url);
    expect(await cspViolations(page), url).toEqual([]);
  }

  await context.close();
});

test("the chapter accent color survives without an inline <style>", async ({ browser }) => {
  // The per-chapter accent used to be injected as a <style> block, which
  // `style-src 'self'` blocks — a page can look correct in the DOM and still
  // render unthemed, so assert on the computed color, not the markup.
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await watchCspViolations(page);
  await page.goto("/");

  const accent = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--color-accent").trim(),
  );
  expect(accent).not.toBe("");
  expect(await cspViolations(page)).toEqual([]);

  await context.close();
});
