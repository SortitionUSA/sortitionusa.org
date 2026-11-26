import { test, expect } from "@playwright/test";
import { chapterContext, fetchAsTenant, loginAs } from "./helpers";

/**
 * End-to-end coverage for the two stored-XSS fixes:
 *  - the meeting-location field stores a validated JSON document and is
 *    rendered through our own escaping renderer, never as raw HTML;
 *  - uploads are validated by magic bytes, so an HTML file cannot be stored
 *    and later served as an executable document.
 */

test("script typed into the location editor is rendered as text, not markup", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/design");

  const editor = page.locator(".ProseMirror");
  await expect(editor).toBeVisible();
  await editor.click();
  await editor.pressSequentially("<script>window.__pwned = true</script> Park in Lot B.");
  await page.click('button[type="submit"]:has-text("Save changes")');

  // Fail loudly if the payload ever executes.
  let pwned = false;
  page.on("dialog", async (d) => {
    pwned = true;
    await d.dismiss();
  });

  await page.goto("/location");
  await expect(page.locator("article")).toContainText("Park in Lot B.");
  await expect(page.locator("article")).toContainText("<script>");
  // The text is present, but only as text — no script element was created.
  expect(await page.locator("article script").count()).toBe(0);
  expect(await page.evaluate(() => "__pwned" in window)).toBe(false);
  expect(pwned).toBe(false);

  await context.close();
});

test("the location editor round-trips content through the JSON document format", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/design");
  const editor = page.locator(".ProseMirror");
  await editor.click();
  await editor.pressSequentially("We meet in the community hall.");
  await page.click('button[type="submit"]:has-text("Save changes")');

  await page.goto("/location");
  await expect(page.locator("article")).toContainText("We meet in the community hall.");

  // Re-opening the editor shows the saved content, proving the stored
  // document parses back into the editor's schema.
  await page.goto("/admin/design");
  await expect(page.locator(".ProseMirror")).toContainText("We meet in the community hall.");

  await context.close();
});

test("an HTML file disguised as an image is rejected on upload", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/design");
  await page.setInputFiles("#photo", {
    name: "payload.png",
    mimeType: "image/png",
    buffer: Buffer.from("<html><script>window.__pwned = true</script></html>"),
  });
  await page.click('button[type="submit"]:has-text("Save changes")');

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

  await page.goto("/admin/design");
  await page.setInputFiles("#photo", { name: "group.png", mimeType: "image/png", buffer: png });
  await page.click('button[type="submit"]:has-text("Save changes")');

  await page.goto("/admin/design");
  const img = page.locator('img[alt="Current group photo"]');
  await expect(img).toBeVisible();

  const src = await img.getAttribute("src");
  expect(src).toMatch(/^\/media\/chapters\/dc\/content\/photos\/.+\.png$/);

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
  await dcPage.goto("/admin/design");
  await dcPage.setInputFiles("#photo", { name: "group.png", mimeType: "image/png", buffer: png });
  await dcPage.click('button[type="submit"]:has-text("Save changes")');

  await dcPage.goto("/admin/design");
  const src = await dcPage.locator('img[alt="Current group photo"]').getAttribute("src");
  expect(src).toBeTruthy();

  // The same key requested from a different chapter's host must 404.
  const sfContext = await chapterContext(browser, "sf");
  const cross = await fetchAsTenant(sfContext, "sf", src!);
  expect(cross.status()).toBe(404);

  await dcContext.close();
  await sfContext.close();
});
