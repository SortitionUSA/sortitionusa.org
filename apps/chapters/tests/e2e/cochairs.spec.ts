import { expect, test } from "@playwright/test";
import { chapterContext, loginAs, signupAs } from "./helpers";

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

test("a chapter not taking members offers no way to join, and says so", async ({ browser }) => {
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();
  // Holding no role here, so it is the chapter and not their belonging that decides.
  await loginAs(page, "global@example.com");

  await page.goto("/");
  await expect(page.locator("main")).toContainText("Not currently accepting new members.");
  await expect(page.locator('main a[href="/signup"]')).toHaveCount(0);

  await context.close();
});

test("a member sees the others by name and never by address, unless they opt out", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await signupAs(page, "roster-check@example.com");
  await page.goto("/account");
  await page.fill("#displayName", "Roster Check");
  await page.getByRole("button", { name: "Save", exact: true }).click();

  const readerContext = await chapterContext(browser, "dc");
  const reader = await readerContext.newPage();
  // The list is its members' alone: a visitor is sent to log in.
  await reader.goto("/members");
  await expect(reader).toHaveURL(/\/login/);
  await signupAs(reader, "roster-reader@example.com");

  const row = reader.locator("tbody tr", { hasText: "Roster Check" });
  await reader.goto("/members?q=Roster");
  await expect(row).toHaveCount(1);
  // Nor any control over the others' roles.
  await expect(reader.locator("tbody select, #email")).toHaveCount(0);
  await reader.goto("/members");
  await expect(reader.locator("table")).not.toContainText("@");
  await expect(reader.locator("main")).not.toContainText("Not listed:");

  // Shown until they say otherwise, on /account — and then counted, not shown.
  await page.goto("/account");
  const listed = page.getByLabel("Show me in my chapter's list of members");
  await expect(listed).toBeChecked();
  await listed.uncheck();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("p[role=status]")).toContainText("Saved.");
  // The render answering the save shows it, not the session's snapshot from before.
  await expect(listed).not.toBeChecked();

  await reader.goto("/members");
  await expect(reader.locator("main")).toContainText("Not listed: 1 member.");
  await reader.goto("/members?q=Roster");
  await expect(row).toHaveCount(0);

  // And back, leaving DC as it was for every test after this one.
  await listed.check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(listed).toBeChecked();

  await readerContext.close();
  await context.close();
});
