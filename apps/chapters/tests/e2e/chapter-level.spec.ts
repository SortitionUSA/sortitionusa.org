import { test, expect } from "@playwright/test";
import { WEBSITE_ORIGIN, chapterContext, chooseInCombobox, loginAs, originFor } from "./helpers";

/**
 * The level and the location are fields of the admin page whose controls depend
 * on who is reading it, so what each of them is actually served is worth checking in
 * a browser rather than inferred from the capability table.
 */
test("a chapter admin sees their level and is given nothing to change it with", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto(`${originFor("dc")}/settings`);

  const field = page.locator("#basics form > div").filter({ hasText: "Status" }).first();
  await expect(field).toContainText("Leading");
  // Not a disabled input, not a hidden one: no control at all. A disabled
  // <select> would submit nothing either, but it reads as "yours, just not
  // right now", and this is not the chapter's field to set.
  await expect(field.locator("select, input")).toHaveCount(0);

  await expect(page.locator("#scope, #stateCode, #locality")).toHaveCount(0);
  // Nor is deleting the chapter theirs.
  await expect(page.locator("#delete")).toHaveCount(0);

  // The rest of the page is still theirs, and still saves — the point of
  // checking each field against what the submission changes.
  await page.fill("#membership", "Come to a meeting.");
  await page.click('button[type="submit"]:has-text("Save details")');
  await expect(page.locator(".form-error")).toHaveCount(0);

  await page.goto(`${originFor("dc")}/settings`);
  await expect(page.locator("#membership")).toHaveValue("Come to a meeting.");
  // Saving an unrelated field left the level exactly as it was — the write it
  // was never charged for is also the write it never made.
  await expect(page.locator("#basics form > div").filter({ hasText: "Status" }).first()).toContainText(
    "Leading",
  );

  await context.close();
});

test("a global admin can set a chapter's level", async ({ browser }) => {
  // Global admins reach a chapter's admin area through the SSO handoff, which
  // is how this capability is exercised in practice: the grant is scoped to no
  // chapter, and it answers on whichever one they land in.
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  // From the global admin's chapter map, on the main website: California's section, and its
  // chapter's way in.
  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters#CA`);
  await page.getByRole("link", { name: "Manage SF Chapter" }).click();
  await expect(page).toHaveURL(`${originFor("sf")}/settings`);

  await expect(page.locator("#level")).toHaveValue("starting");
  await page.selectOption("#level", "leading");
  await page.click('button[type="submit"]:has-text("Save basics")');
  await expect(page.locator(".form-error")).toHaveCount(0);

  await page.goto(`${originFor("sf")}/settings`);
  await expect(page.locator("#level")).toHaveValue("leading");

  await context.close();
});

test("a chapter's locality is asked for only when it is a local one", async ({ browser }) => {
  const context = await chapterContext(browser, "sf");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");
  await page.goto("/settings");

  // The field is the collapsing row, not the input inside it — see <Reveal>.
  const locality = page.locator(".reveal", { has: page.locator("#locality") });
  await expect(locality).toBeVisible();
  await chooseInCombobox(page, "scope", "State");
  await expect(locality).toBeHidden();
  // A field nobody was shown posts nothing, so it can't be saved by accident.
  await expect(page.locator("#locality")).toBeDisabled();

  await context.close();
});
