import { test, expect } from "@playwright/test";
import { chapterContext, loginAs, originFor } from "./helpers";

/**
 * The level is the one field on the Design form whose control depends on who
 * is reading it, so what each of them is actually served is worth checking in
 * a browser rather than inferred from the capability table.
 */
test("a chapter admin sees their level and is given nothing to change it with", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto(`${originFor("dc")}/admin/design`);

  const field = page.locator("form > div").filter({ hasText: "Chapter level" }).first();
  await expect(field).toContainText("Leading");
  // Not a disabled input, not a hidden one: no control at all. A disabled
  // <select> would submit nothing either, but it reads as "yours, just not
  // right now", and this is not the chapter's field to set.
  await expect(field.locator("select, input")).toHaveCount(0);

  // The rest of the form is still theirs, and still saves — the point of
  // checking each field against what the submission changes.
  await page.fill("#goal", "Local Meet Ups");
  await page.click('button[type="submit"]:has-text("Save changes")');
  await expect(page.locator(".form-error")).toHaveCount(0);

  await page.goto(`${originFor("dc")}/admin/design`);
  await expect(page.locator("#goal")).toHaveValue("Local Meet Ups");
  // Saving an unrelated field left the level exactly as it was — the write it
  // was never charged for is also the write it never made.
  await expect(page.locator("form > div").filter({ hasText: "Chapter level" }).first()).toContainText(
    "Leading",
  );

  await context.close();
});

test("a global admin can set a chapter's level, and the map follows", async ({ browser }) => {
  // Global admins reach a chapter's admin area through the SSO handoff, which
  // is how this capability is exercised in practice: the grant is scoped to no
  // chapter, and it answers on whichever one they land in.
  const context = await chapterContext(browser, "chapters");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${originFor("chapters")}/admin`);
  await page.click('a[href="/api/handoff/chapter-sf"]');
  await page.goto(`${originFor("sf")}/admin/design`);

  await expect(page.locator("#level")).toHaveValue("starting");
  await page.selectOption("#level", "leading");
  await page.click('button[type="submit"]:has-text("Save changes")');
  await expect(page.locator(".form-error")).toHaveCount(0);

  await page.goto(`${originFor("sf")}/admin/design`);
  await expect(page.locator("#level")).toHaveValue("leading");

  // The map is the reason the column exists, so follow it there.
  await page.goto(`${originFor("chapters")}/`);
  await expect(page.locator('svg a[aria-label*="California"]')).toHaveAttribute(
    "aria-label",
    /SF Chapter \(Leading\)/,
  );

  await context.close();
});
