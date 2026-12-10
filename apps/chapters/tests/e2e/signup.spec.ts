import { test, expect } from "@playwright/test";
import {
  GLOBAL_ORIGIN,
  SESSION_COOKIE,
  WEBSITE_ORIGIN,
  chapterContext,
  confirmSignup,
  originFor,
  signupAs,
  cookiesOn,
} from "./helpers";

test("signup on a chapter that doesn't require approval grants member access immediately", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  // Joining finishes on the accounts host and sends the new member back to the
  // chapter, which signs them in by aligning.
  await signupAs(page, "new-dc-member@example.com");
  await expect(page).toHaveURL(`${originFor("dc")}/`);
  expect((await cookiesOn(context, "dc")).filter((c) => c.name === SESSION_COOKIE)).toHaveLength(1);

  await context.close();
});

test("signup on a chapter that requires approval lands on the pending page", async ({ browser }) => {
  const context = await chapterContext(browser, "sf");
  const page = await context.newPage();

  // No role yet, so there's no session to hand over — just the chapter's
  // public "pending" page.
  await signupAs(page, "new-sf-member@example.com");
  await expect(page).toHaveURL(`${originFor("sf")}/signup/pending`);

  await context.close();
});

test("signup is not available when a chapter isn't accepting members", async ({ browser }) => {
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();

  const res = await page.goto("/signup");
  expect(res?.status()).toBe(404);

  await context.close();
});

test("joining Sortition USA alone welcomes a member, who can join a chapter later", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();

  // No chapter named: the sign-up is national, and with nowhere to hand them
  // on to, it ends on the website's /join, which greets a member.
  await signupAs(page, "new-national-member@example.com");
  await expect(page).toHaveURL(new RegExp(`^${WEBSITE_ORIGIN}/join`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome to Sortition USA");

  // A chapter's sign-up is still offered to them: signed in already, they go
  // straight to /join for it.
  await page.goto(`${originFor("dc")}/signup`);
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/join?chapter=dc`);
  await page.click('button[type="submit"]:not(.site-header *)');
  await expect(page).toHaveURL(`${originFor("dc")}/`);
  // Signed in there, though dc had already looked and found them no member.
  expect((await cookiesOn(context, "dc")).filter((c) => c.name === SESSION_COOKIE)).toHaveLength(1);

  await context.close();
});

test("confirming an address makes no member: /join asks for names, and a public name follows them", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();

  await confirmSignup(page, "confirmed-not-joined@example.com");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Become a member of Sortition USA");

  // Leaving now leaves them signed in but no member: the root sends them back.
  await page.goto(`${GLOBAL_ORIGIN}/`);
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/join`);

  await page.fill("#firstName", "Robin");
  await page.fill("#lastName", "Sample");
  await expect(page.locator("#displayName")).toHaveValue("Robin Sample");
  // Written over, it stops following.
  await page.fill("#displayName", "Rob");
  await page.fill("#lastName", "Example");
  await expect(page.locator("#displayName")).toHaveValue("Rob");

  await page.click('button[type="submit"]:not(.site-header *)');
  await expect(page).toHaveURL(new RegExp(`^${WEBSITE_ORIGIN}/join`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome to Sortition USA");

  await page.goto(`${GLOBAL_ORIGIN}/account`);
  await expect(page.locator("#firstName")).toHaveValue("Robin");
  await expect(page.locator("#lastName")).toHaveValue("Example");
  await expect(page.locator("#displayName")).toHaveValue("Rob");

  await context.close();
});

test("a /join that fails keeps the chapter it was for, and says why", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await confirmSignup(page, "join-fails@example.com");
  // Blank once trimmed: past the browser's `required`, refused by the action.
  await page.fill("#firstName", "   ");
  await page.fill("#lastName", "Example");
  await page.click('button[type="submit"]:not(.site-header *)');

  await expect(page.getByRole("alert")).toHaveText("Enter your first name.");
  await expect(page.locator('input[name="chapter"]')).toHaveValue("dc");

  await page.fill("#firstName", "Jo");
  await page.click('button[type="submit"]:not(.site-header *)');
  await expect(page).toHaveURL(`${originFor("dc")}/`);

  await context.close();
});
