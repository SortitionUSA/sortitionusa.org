import { test, expect, type Page } from "@playwright/test";
import { chapterContext, loginAs } from "./helpers";

/**
 * The app-wide security headers are applied at one choke point
 * (src/middleware.ts), but what makes the CSP enforceable is a property of the
 * pages themselves: no inline script, and no inline <style> element. That's
 * easy to break by accident — an `is:inline` script, a `set:html` into a
 * <style>, or flipping build.inlineStylesheets back to "auto" all reintroduce
 * one — and the page keeps working locally while the browser silently blocks
 * it in production. So these run the real Worker and listen for the browser's
 * own violation events rather than asserting on the header text alone.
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

test("every routed response carries the app-wide security headers", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  for (const path of ["/", "/login", "/signup", "/admin", "/admin/design"]) {
    const res = await page.goto(path);
    const headers = res!.headers();

    const csp = headers["content-security-policy"];
    // script-src without 'unsafe-inline'/'unsafe-eval' is the whole point:
    // with either of those present an injected <script> executes and the rest
    // of the policy is decoration.
    expect(csp, path).toContain("script-src 'self'");
    expect(csp, path).not.toContain("unsafe-eval");
    expect(csp, path).toMatch(/script-src 'self';/);
    expect(csp, path).toContain("frame-ancestors 'self'");
    expect(csp, path).toContain("base-uri 'none'");
    expect(csp, path).toContain("object-src 'none'");
    expect(csp, path).toContain("form-action 'self'");

    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
    expect(headers["cross-origin-opener-policy"], path).toBe("same-origin");
    expect(headers["permissions-policy"], path).toContain("geolocation=()");
  }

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

test("the global admin site is covered too", async ({ browser }) => {
  const context = await chapterContext(browser, "local");
  const page = await context.newPage();
  await watchCspViolations(page);
  await loginAs(page, "global@example.com");

  for (const path of ["/", "/admin/chapters", "/admin/roles"]) {
    const res = await page.goto(path);
    expect(res!.headers()["content-security-policy"], path).toContain("script-src 'self'");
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
