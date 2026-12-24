import { test, expect } from "@playwright/test";
import { chapterContext, fetchAsTenant, loginAs } from "./helpers";

/**
 * End-to-end coverage for the two stored-XSS fixes:
 *  - what an admin types about their chapter is text, never markup;
 *  - uploads are validated by magic bytes, so an HTML file cannot be stored
 *    and later served as an executable document.
 */

test("script typed into the chapter's own words is rendered as text, not markup", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/settings");
  await page
    .locator("#details")
    .getByRole("textbox", { name: "Description" })
    .fill("<script>window.__pwned = true</script> Park in Lot B.");
  await page.click('button:has-text("Save details")');

  await page.goto("/");
  await expect(page.locator("main")).toContainText("<script>window.__pwned = true</script> Park in Lot B.");
  // The text is present, but only as text — no script element was created.
  expect(await page.evaluate(() => "__pwned" in window)).toBe(false);

  await context.close();
});

test("an HTML file disguised as an image is rejected on upload", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/settings");
  await page.setInputFiles("#logo", {
    name: "payload.png",
    mimeType: "image/png",
    buffer: Buffer.from("<html><script>window.__pwned = true</script></html>"),
  });
  await page.click('button[type="submit"]:has-text("Save basics")');

  await expect(page.locator('[role="alert"]')).toContainText("Unsupported image format");

  await context.close();
});

test("a real PNG uploads and is served with hardened headers", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  // Smallest valid 1x1 PNG.
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );

  await page.goto("/settings");
  await page.setInputFiles("#logo", { name: "logo.png", mimeType: "image/png", buffer: png });
  await page.click('button[type="submit"]:has-text("Save basics")');

  await page.goto("/settings");
  const img = page.locator('img[alt="Current logo"]');
  await expect(img).toBeVisible();

  const src = await img.getAttribute("src");
  expect(src).toMatch(/^\/media\/chapters\/dc\/public\/logos\/.+\.png$/);

  const res = await fetchAsTenant(context, "dc", src!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/png");
  expect(res.headers()["x-content-type-options"]).toBe("nosniff");

  await context.close();
});

test("one chapter cannot fetch another chapter's media", async ({ browser }) => {
  const dcContext = await chapterContext(browser, "dc");
  const dcPage = await dcContext.newPage();
  await loginAs(dcPage, "admin@example.com");

  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  await dcPage.goto("/settings");
  await dcPage.setInputFiles("#logo", { name: "logo.png", mimeType: "image/png", buffer: png });
  await dcPage.click('button[type="submit"]:has-text("Save basics")');

  await dcPage.goto("/settings");
  const src = await dcPage.locator('img[alt="Current logo"]').getAttribute("src");
  expect(src).toBeTruthy();

  // The same key requested from a different chapter's host must 404.
  const sfContext = await chapterContext(browser, "sf");
  const cross = await fetchAsTenant(sfContext, "sf", src!);
  expect(cross.status()).toBe(404);

  await dcContext.close();
  await sfContext.close();
});
