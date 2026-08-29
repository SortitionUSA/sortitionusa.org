import { test, expect } from "@playwright/test";
import { chapterContext, loginAs, originFor } from "./helpers";

/**
 * The meeting-location field has two front ends: the ProseMirror editor, and a
 * plain textarea for browsers without JS. The textarea is seeded with a
 * *flattened* rendering of the stored document, so anything that writes it
 * back unconditionally destroys structure — see the fallback branch in
 * src/actions/design.ts.
 */

/** Gives the dc chapter a document with structure worth losing. */
async function seedRichLocation(browser: Parameters<typeof chapterContext>[0]) {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/design");
  const editor = page.locator(".ProseMirror");
  await expect(editor).toBeVisible();
  await editor.click();
  // These specs run serially against one seeded database, so start from an
  // empty document rather than appending to whatever a previous test left.
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await editor.pressSequentially("Where we meet");
  await page.click('.rich-text-toolbar button[title="Heading 2"]');
  await page.keyboard.press("Enter");
  await page.click('.rich-text-toolbar button[title="Paragraph"]');
  await editor.pressSequentially("Community hall, Lot B.");
  await page.click('button[type="submit"]:has-text("Save changes")');

  await page.goto("/location");
  await expect(page.locator("article h2")).toHaveText("Where we meet");

  await context.close();
}

test("a no-JS save that doesn't touch the location leaves its structure intact", async ({ browser }) => {
  await seedRichLocation(browser);

  // Same site, but this browser never runs the editor — so the textarea is
  // live and carries only the flattened text.
  const noJs = await browser.newContext({
    baseURL: originFor("dc"),
    ignoreHTTPSErrors: true,
    javaScriptEnabled: false,
  });
  const page = await noJs.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/design");
  await expect(page.locator(".ProseMirror")).toHaveCount(0);
  const textarea = page.locator("#meetingLocationText");
  await expect(textarea).toBeEnabled();
  // It holds the flattened rendering: the heading is now indistinguishable
  // from a paragraph, which is exactly why writing it back would be lossy.
  await expect(textarea).toHaveValue(/Where we meet/);

  // Change something unrelated and save, without touching the location.
  await page.selectOption("#themeAccentKey", { index: 1 });
  await page.click('button[type="submit"]:has-text("Save changes")');

  await page.goto("/location");
  await expect(page.locator("article h2")).toHaveText("Where we meet");
  await expect(page.locator("article")).toContainText("Community hall, Lot B.");

  await noJs.close();
});

test("a no-JS save that does edit the location still applies", async ({ browser }) => {
  await seedRichLocation(browser);

  const noJs = await browser.newContext({
    baseURL: originFor("dc"),
    ignoreHTTPSErrors: true,
    javaScriptEnabled: false,
  });
  const page = await noJs.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/design");
  await page.fill("#meetingLocationText", "We now meet at the library.");
  await page.click('button[type="submit"]:has-text("Save changes")');

  await page.goto("/location");
  await expect(page.locator("article")).toContainText("We now meet at the library.");
  // Deliberately flattened: a plain-text edit replaces the document, so the
  // heading is gone. Preserving structure is only for untouched saves.
  await expect(page.locator("article h2")).toHaveCount(0);

  await noJs.close();
});
