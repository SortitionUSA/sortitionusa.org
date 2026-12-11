import { test, expect } from "@playwright/test";
import {
  GLOBAL_ORIGIN,
  SESSION_COOKIE,
  WEBSITE_ORIGIN,
  chapterContext,
  cookiesOn,
  followSignInLink,
  originFor,
  signupAs,
  submitSignup,
} from "./helpers";

test("signup on a chapter that doesn't require approval makes a member of it at once", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  // Joining is the website's /join; the emailed link signs them in there, and the chapter signs
  // them in by aligning as soon as it is opened.
  await signupAs(page, "new-dc-member@example.com");
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/members`);
  await page.goto("/members");
  await expect(page).toHaveURL(`${originFor("dc")}/members`);
  expect((await cookiesOn(context, "dc")).filter((c) => c.name === SESSION_COOKIE)).toHaveLength(1);

  await context.close();
});

test("signup on a chapter that requires approval says an organizer will approve it", async ({ browser }) => {
  const context = await chapterContext(browser, "sf");
  const page = await context.newPage();

  await submitSignup(page, "new-sf-member@example.com");
  await expect(page).toHaveURL(/step=welcome/);
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page).toHaveURL(/step=next/);
  await expect(page.getByRole("status").first()).toContainText("An organizer needs to approve your request");
  // In a chapter already, if not yet approved: not offered another.
  await expect(page.getByRole("heading", { name: "Join a chapter" })).toHaveCount(0);

  await context.close();
});

test("signup is not available when a chapter isn't accepting members", async ({ browser }) => {
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();

  const res = await page.goto("/signup");
  expect(res?.status()).toBe(404);

  await context.close();
});

test("joining Sortition USA alone ends on next steps, and a chapter can be joined later", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();

  // No chapter named: the accounts host's /signup leads to the website's /join.
  await submitSignup(page, "new-national-member@example.com");
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByRole("heading", { name: "Join a chapter" })).toBeVisible();
  // Not signed in until the emailed link is followed.
  await expect(page.getByRole("status")).toContainText("Check your email for a link to log in.");
  await followSignInLink(page, "new-national-member@example.com");
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/members`);

  // A chapter's sign-up is still offered to them: signed in, their address is their account's.
  await page.goto(`${originFor("dc")}/signup`);
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/join?chapter=dc`);
  await expect(page.locator("#email")).toHaveValue("new-national-member@example.com");
  await expect(page.locator("#firstName")).toHaveValue("Sam");
  await page.check('input[name="mission"]');
  await page.check('input[name="conduct"]');
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/step=welcome/);
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByText("You’re now signed in")).toBeVisible();

  await page.goto(`${originFor("dc")}/members`);
  await expect(page).toHaveURL(`${originFor("dc")}/members`);

  await context.close();
});

test("an address that already has an account changes nothing, and is mailed a link to log in", async ({
  browser,
}) => {
  const owner = await chapterContext(browser, "accounts");
  await signupAs(await owner.newPage(), "taken@example.com");

  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await submitSignup(page, "taken@example.com", "/signup", { firstName: "Not", lastName: "Them" });
  // No questionnaire to answer as someone else's account.
  await expect(page).toHaveURL(/step=next/);

  const ownerPage = await owner.newPage();
  await ownerPage.goto(`${GLOBAL_ORIGIN}/account`);
  await expect(ownerPage.locator("#firstName")).toHaveValue("Sam");
  await expect(ownerPage.locator("#lastName")).toHaveValue("Signup");

  await owner.close();
  await context.close();
});

test("a sign-up that fails keeps the chapter it was for, and says why", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  // Blank once trimmed: past the browser's `required`, refused by the page.
  await submitSignup(page, "join-fails@example.com", "/signup", { firstName: "   " });
  await expect(page.getByRole("alert")).toHaveText("Check the fields marked below.");
  await expect(page.locator("#firstName-error")).toContainText("This is required.");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("DC Chapter membership");

  await page.fill("#firstName", "Jo");
  await page.check('input[name="mission"]');
  await page.check('input[name="conduct"]');
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/step=welcome/);
  await expect(page).toHaveURL(/chapter=dc/);

  await context.close();
});

test("the questionnaire is kept for a new member who answers it", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();

  await submitSignup(page, "answers@example.com");
  await page.fill("#location", "Tucson");
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page).toHaveURL(/step=next/);
  // Answered once: the token is spent, and the page doesn't ask again.
  await page.goto(`${WEBSITE_ORIGIN}/join?step=welcome`);
  await expect(page).toHaveURL(/step=next/);

  await context.close();
});
