import { expect, test } from "@playwright/test";
import { chapterContext, chooseInCombobox, loginAs, openAccount, signupAs } from "./helpers";

test("a chair is chosen among the chapter's people, and named on its public page", async ({ browser }) => {
  // signupAs names every account it makes "Sam Signup".
  const member = await chapterContext(browser, "dc");
  await signupAs(await member.newPage(), "chair-check@example.com");
  await member.close();

  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  const row = page.locator("tbody tr", { hasText: "chair-check@example.com" });
  const setRole = async (role: string) => {
    await page.goto("/members?q=chair-check");
    await row.locator("select").selectOption(role);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("status")).toHaveText("Roles saved.");
    await expect(row.locator("select")).toHaveValue(role);
  };

  await setRole("chair");
  await page.goto("/");
  // Named first among the members, as the chapter's chair.
  const people = page.locator(".chapter-people");
  await expect(people).toContainText(/Sortition USA members:\s*Sam Signup\s*\(chair\)/);

  await setRole("member");
  await page.goto("/");
  await expect(people).not.toContainText("(chair)");

  await context.close();
});

test("an invitation-only chapter offers no way to join, and says so", async ({ browser }) => {
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();
  // Holding no role here, so it is the chapter and not their belonging that decides.
  await loginAs(page, "global@example.com");

  await page.goto("/");
  await expect(page.locator("main")).toContainText("Membership is by invitation only.");
  await expect(page.locator('main a[href="/signup"]')).toHaveCount(0);

  await context.close();
});

test("a member is shown to others as they choose: to everyone, to members, or to administrators", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await signupAs(page, "roster-check@example.com");
  const save = async (form: string) => {
    await page
      .locator("form", { has: page.locator(form) })
      .getByRole("button", { name: "Save", exact: true })
      .click();
    await expect(page.locator("p[role=status]")).toHaveText("Saved.");
  };
  await openAccount(page);
  await page.fill("#displayName", "Roster Check");
  await save("#displayName");
  const choose = async (handle: string) => {
    await openAccount(page);
    await chooseInCombobox(page, "handleVisibility", handle);
    await save("#handleVisibility");
  };
  await choose("only to members");

  const visitorContext = await chapterContext(browser, "dc");
  const visitor = await visitorContext.newPage();
  // The list is its members' alone: a visitor is sent to log in.
  await visitor.goto("/members");
  await expect(visitor).toHaveURL(/\/login/);
  const readerContext = await chapterContext(browser, "dc");
  const reader = await readerContext.newPage();
  await signupAs(reader, "roster-reader@example.com");

  /** Whether the chapter's own page names them to a visitor, and its list to another member. */
  const named = async () => {
    await visitor.goto("/");
    await reader.goto("/members?q=Roster");
    return [
      (await visitor.locator(".chapter-people").textContent())!.includes("Roster Check"),
      (await reader.locator("tbody tr", { hasText: "Roster Check" }).count()) === 1,
    ];
  };
  expect(await named()).toEqual([false, true]);
  // Nor any control over the others' roles, nor their addresses.
  await expect(reader.locator("tbody select, #email")).toHaveCount(0);
  await expect(reader.locator("table")).not.toContainText("@");

  await choose("publicly");
  expect(await named()).toEqual([true, true]);

  await choose("only to administrators");
  expect(await named()).toEqual([false, false]);

  for (const each of [visitorContext, readerContext, context]) await each.close();
});

// The leadership page shows image, handle and bio to anyone, so it is offered only once all three
// are public: live as the dropdowns change, and on the server, whatever the form sends.
test("the leadership checkbox waits until all three are shown publicly", async ({ browser }) => {
  const member = await chapterContext(browser, "dc");
  const page = await member.newPage();
  await signupAs(page, "leader-check@example.com");

  // A chair has a place on the leadership page, and so is offered it.
  const admin = await chapterContext(browser, "dc");
  const adminPage = await admin.newPage();
  await loginAs(adminPage, "admin@example.com");
  const row = adminPage.locator("tbody tr", { hasText: "leader-check@example.com" });
  const setRole = async (role: string) => {
    await adminPage.goto("/members?q=leader-check");
    await row.locator("select").selectOption(role);
    await adminPage.getByRole("button", { name: "Save changes" }).click();
    await expect(adminPage.getByRole("status")).toHaveText("Roles saved.");
  };
  await setRole("chair");

  try {
    await openAccount(page);
    const leadership = page.getByRole("checkbox", { name: /leadership page/ });
    const save = async () => {
      await page.locator("form", { has: leadership }).getByRole("button", { name: "Save" }).click();
      await expect(page.locator("p[role=status]")).toHaveText("Saved.");
    };
    for (const id of ["photoVisibility", "handleVisibility"]) await chooseInCombobox(page, id, "publicly");
    await expect(leadership).toBeDisabled();
    await chooseInCombobox(page, "bioVisibility", "publicly");
    await expect(leadership).toBeEnabled();
    await leadership.check();
    await save();
    await expect(leadership).toBeChecked();

    await chooseInCombobox(page, "bioVisibility", "only to members");
    await expect(leadership).toBeDisabled();
    // A form that sends it anyway is answered no.
    await leadership.evaluate((box) => box.removeAttribute("disabled"));
    await save();
    await expect(leadership).not.toBeChecked();
    await expect(leadership).toBeDisabled();
  } finally {
    await setRole("member");
    for (const each of [member, admin]) await each.close();
  }
});
