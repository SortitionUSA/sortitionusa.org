import { expect, test } from "@playwright/test";
import { chapterContext, chooseInCombobox, loginAs } from "./helpers";
import { UNNAMED_MEMBER_LABEL } from "../../src/lib/accounts/profile";

test("a co-chair is picked from one dropdown, which asks for a name only when naming someone", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/design");

  // The name field is the collapsing row, not the input inside it — see <Reveal>.
  const nameField = page.locator(".reveal", { has: page.locator("#cochair1Name") });
  await expect(nameField).toBeHidden();
  // A field nobody was shown posts nothing, so it can't be saved by accident.
  await expect(page.locator("#cochair1Name")).toBeDisabled();

  await chooseInCombobox(page, "cochair1", "Name someone");
  await expect(nameField).toBeVisible();
  await page.fill("#cochair1Name", "Jane Doe");

  await chooseInCombobox(page, "cochair2", "coordinator@example.com");

  await page.click('button[type="submit"]:has-text("Save changes")');
  await expect(page.locator("p[role=status]")).toContainText("Saved.");

  await expect(page.locator("#cochair1")).toHaveValue("text");
  await expect(page.locator("#cochair1Name")).toHaveValue("Jane Doe");
  await expect(page.locator("#cochair2")).toHaveValue("member:user-coordinator");
  // The coordinator has no name on their account, so they are linked but
  // can't be shown — said here, where the admin can do something about it.
  await expect(page.locator(".cochair-slot").nth(1)).toContainText("hasn't set a name");

  // The coordinator can't be named, but can be counted beside a name that can.
  await page.goto("/about");
  await expect(page.locator(".cochairs li")).toHaveText(["Jane Doe", "and one other"]);
  // Beside the name, drawn from it, and not part of its text (above).
  await expect(page.locator(".cochairs li .portrait .initials")).toHaveAttribute("data-initials", "JD");
  await page.goto("/");
  await expect(page.locator(".chapter-facts")).toContainText("Co-chairs: Jane Doe and one other");

  // Leave DC as the seed made it for every test after this one.
  await page.goto("/admin/design");
  await chooseInCombobox(page, "cochair1", "Not set");
  await chooseInCombobox(page, "cochair2", "Not set");
  await page.click('button[type="submit"]:has-text("Save changes")');
  await expect(page.locator("p[role=status]")).toContainText("Saved.");

  await context.close();
});

test("About on a chapter not taking members offers no way to join, and nothing in its place", async ({
  browser,
}) => {
  // `accepting_members` is a 0/1 column, and JSX renders the 0 that a bare
  // `&&` short-circuits to.
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();
  await loginAs(page, "member-nyc@example.com");

  await page.goto("/about");
  await expect(page.locator(".cochairs")).toBeVisible();
  // Every word on the page sits in an element; a bare text node in <main> is
  // the falsy value a condition rendered instead of nothing.
  const strayText = await page.locator("main").evaluate((main) =>
    [...main.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent?.trim())
      .filter(Boolean),
  );
  expect(strayText).toEqual([]);
  await expect(page.locator(".join")).toHaveCount(0);

  await context.close();
});

test("About shows a chapter's members to its members, by name and never by address, and to nobody else", async ({
  browser,
}) => {
  // DC is public: anyone may read About, but only a member sees who belongs.
  const anonymous = await chapterContext(browser, "dc");
  const visitor = await anonymous.newPage();
  await visitor.goto("/about");
  await expect(visitor.locator(".cochairs")).toBeVisible();
  await expect(visitor.locator(".members")).toHaveCount(0);
  await anonymous.close();

  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");
  await page.goto("/about");
  // The seed's admin and coordinator at least; other tests may have joined more.
  const members = page.locator(".members li");
  expect(await members.count()).toBeGreaterThanOrEqual(2);
  await expect(members.first().locator(".portrait")).toBeVisible();
  // Neither seeded account has a name: each is a portrait, read out as a member, never as an address.
  await expect(page.locator(".members")).not.toContainText("@");
  await expect(page.locator(".members .visually-hidden").first()).toHaveText(UNNAMED_MEMBER_LABEL);

  await context.close();
});
