import { expect, test } from "@playwright/test";
import { chapterContext, chooseInCombobox, loginAs, signupAs } from "./helpers";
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

  // A plain member, who administers nothing here, still sees who belongs.
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await signupAs(page, "roster-check@example.com", "/signup");
  await page.goto("/about");
  const members = page.locator(".members li");
  // signupAs names every account it makes "Sam Signup", so other tests' sign-ups are here too, and
  // the seed's unnamed admin and coordinator.
  await expect(members.filter({ hasText: "Sam Signup" }).first().locator(".portrait")).toBeVisible();
  expect(await members.count()).toBeGreaterThanOrEqual(3);
  // Every member is named or read out as unnamed, and never by their address.
  await expect(page.locator(".members")).not.toContainText("@");
  await expect(page.locator(".members li > span:not(.portrait)")).toHaveCount(await members.count());
  for (const unnamed of await page.locator(".members li > .visually-hidden").all()) {
    await expect(unnamed).toHaveText(UNNAMED_MEMBER_LABEL);
  }

  // Shown until they say otherwise, on /account — and then counted, not shown.
  await expect(page.locator(".members .more")).toHaveCount(0);
  const listedCount = await members.count();
  await page.goto("/account");
  const showOnAbout = page.getByLabel("Show my chapter membership publicly");
  await expect(showOnAbout).toBeChecked();
  await showOnAbout.uncheck();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("p[role=status]")).toContainText("Saved.");
  // The render answering the save shows it, not the session's snapshot from before.
  await expect(showOnAbout).not.toBeChecked();
  await page.goto("/about");
  await expect(members).toHaveCount(listedCount - 1);
  await expect(page.locator(".members .more")).toHaveText("and one more");

  // And back, leaving DC as the seed made it for every test after this one.
  await page.goto("/account");
  await showOnAbout.check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(showOnAbout).toBeChecked();
  await page.goto("/about");
  await expect(members).toHaveCount(listedCount);
  await expect(page.locator(".members .more")).toHaveCount(0);

  await context.close();
});
