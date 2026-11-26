import { test, expect, type Page } from "@playwright/test";
import { chapterContext, loginAs } from "./helpers";

/**
 * What makes the CSP enforceable is a property of the pages themselves: no
 * inline script, and no inline <style> element. That's easy to break by
 * accident — an `is:inline` script, a `set:html` into a <style>, or flipping
 * build.inlineStylesheets back to "auto" all reintroduce one — and the page
 * keeps working locally while the browser silently blocks it in production.
 * Only a browser can tell you, so these listen for its own violation events.
 *
 * The header text itself needs no browser and isn't checked here:
 * tests/integration/security-headers.spec.ts drives the same middleware
 * wrapper that applies it.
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

test("the global admin site is covered too", async ({ browser }) => {
  const context = await chapterContext(browser, "chapters");
  const page = await context.newPage();
  await watchCspViolations(page);
  await loginAs(page, "global@example.com");

  for (const path of ["/", "/admin/chapters", "/admin/roles", "/embed/chapters?chapter=nyc"]) {
    await page.goto(path);
    expect(await cspViolations(page), path).toEqual([]);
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
