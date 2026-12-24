import { expect, test, type Page } from "@playwright/test";
import { WEBSITE_ORIGIN, chapterContext, chooseInCombobox, loginAs, openAccount, signupAs } from "./helpers";

const said = (page: Page) => page.locator('main [role="status"]').first();

test("a chapter's selection goes from a draft to its draw, telling members only what it should", async ({
  browser,
}) => {
  const admin = await (await chapterContext(browser, "dc")).newPage();
  const member = await (await chapterContext(browser, "dc")).newPage();
  const outsider = await (await chapterContext(browser, "nyc")).newPage();
  await loginAs(admin, "admin@example.com");
  await signupAs(member, "selected-member@example.com");
  await loginAs(outsider, "member-nyc@example.com");

  // The member's gender, saved under the wording that says it informs selection.
  await openAccount(member);
  await chooseInCombobox(member, "gender_choice", "Woman");
  await member.locator("#about-you").getByRole("button", { name: "Save" }).click();
  await member.waitForLoadState("networkidle");
  await expect(member.locator("#gender_choice")).toHaveValue("woman");

  await admin.goto(`${WEBSITE_ORIGIN}/members/selections`);
  await admin.fill("#title", "DC board");
  await admin.getByRole("button", { name: "Create draft" }).click();
  await expect(admin).toHaveURL(/\/manage$/);
  const manage = admin.url();
  const selection = manage.replace(/\/manage$/, "");

  // The statistics follow the form before it is saved. One woman is too few, and isn't counted exactly.
  const cell = (name: string) => admin.locator(`tr[data-cell="${name}"]`);
  await expect(cell("woman")).toHaveCount(0);
  await admin.getByRole("checkbox", { name: "Gender" }).check();
  await expect(cell("woman")).toContainText("Under 5");
  await expect(cell("man")).toContainText("0");
  const eligible = admin.locator("[data-eligible]");
  const before = (await eligible.textContent())!;
  expect(before).not.toBe("0");
  await admin.fill("#min_days_member", "400");
  await expect(eligible).toHaveText("0");
  await admin.fill("#min_days_member", "");
  await expect(eligible).toHaveText(before);

  // So does where members live. Nobody here has said, so any place included leaves them all out.
  const california = admin.getByRole("checkbox", { name: "California" });
  await expect(california).toBeDisabled();
  await admin.fill("#description", "Not lost");
  await chooseInCombobox(admin, "lives_in", "Chosen states");
  // With none ticked, neither button sends the form, so nothing typed is lost.
  await admin.getByRole("button", { name: "Save" }).click();
  await admin.getByRole("button", { name: "Publish" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Publish" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);
  await expect(admin.getByRole("checkbox", { name: "Alabama" })).toBeFocused();
  await expect(admin.locator("#description")).toHaveValue("Not lost");
  await california.check();
  await expect(eligible).toHaveText("0");
  await admin.getByRole("button", { name: "Save" }).click();
  await expect(said(admin)).toHaveText("Saved.");
  await expect(california).toBeChecked();
  await chooseInCombobox(admin, "lives_in", "Anywhere");
  await expect(eligible).toHaveText(before);

  // Percentages typed outlast the statistics being read again.
  await chooseInCombobox(admin, "weighting", "Set percentages");
  await cell("woman").getByRole("textbox").fill("40");
  await expect(admin.locator("[data-shares-total]")).toHaveText("40%");
  const read = admin.waitForResponse(/\/stats$/);
  await admin.fill("#seats", "1");
  await read;
  await expect(cell("woman").getByRole("textbox")).toHaveValue("40");
  await chooseInCombobox(admin, "weighting", "Match the pool");
  await expect(cell("woman").getByRole("textbox")).toHaveCount(0);

  // A draft doesn't exist to a member.
  expect((await member.goto(selection))?.status()).toBe(404);

  await admin.getByRole("button", { name: "Publish" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Publish" }).click();
  await expect(said(admin)).toHaveText("Published.");

  // Published, it is the chapter's alone, and says nothing about the groups' sizes.
  expect((await outsider.goto(selection))?.status()).toBe(404);
  await member.goto(`${WEBSITE_ORIGIN}/members/selections`);
  await member.getByRole("link", { name: "DC board" }).click();
  await expect(member.locator("[data-my-place]")).toContainText("You aren't in the pool.");
  await expect(member.locator(".groups")).toContainText("Woman");
  await expect(member.locator("[data-cell]")).toHaveCount(0);
  await member.getByRole("button", { name: "Take part", exact: true }).click();
  await expect(member.locator("[data-my-place]")).toHaveText("You're in the pool.");
  expect((await member.goto(manage))?.url()).toBe(selection);

  await admin.goto(manage);
  await admin.getByRole("button", { name: "Freeze pool" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Freeze pool" }).click();
  await expect(said(admin)).toHaveText("Pool frozen.");
  await member.goto(selection);
  await expect(member.locator('[data-cell="woman"]')).toContainText("(you)");
  await expect(member.getByRole("button", { name: "Take part", exact: true })).toHaveCount(0);

  await admin.getByRole("button", { name: "Select", exact: true }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Select", exact: true }).click();
  await expect(said(admin)).toHaveText("Members selected.");
  await expect(admin.locator("#results")).toContainText("selected-member@example.com");
  await member.goto(selection);
  await expect(member.getByText("You were selected.")).toBeVisible();

  await admin.locator("#results").getByRole("checkbox").check();
  await chooseInCombobox(admin, "reason", "Declined");
  await admin.locator("#results").getByRole("button", { name: "Remove" }).click();
  await expect(said(admin)).toHaveText("Removed.");
  await member.goto(selection);
  await expect(member.getByText("You were selected.")).toHaveCount(0);
  // Too few share the group to name it, and the member is told which row is theirs.
  await expect(member.locator("#removed")).toContainText("Details withheld (you): Declined");

  for (const page of [admin, member, outsider]) await page.context().close();
});
