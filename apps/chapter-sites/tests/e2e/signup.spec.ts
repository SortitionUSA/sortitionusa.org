import { test, expect } from "@playwright/test";
import { SESSION_COOKIE, chapterContext, originFor, signupAs } from "./helpers";

test("signup on a chapter that doesn't require approval grants member access immediately", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  // Signing up finishes on the global host and hands the new member back to
  // the chapter with a session there.
  await signupAs(page, "new-dc-member@example.com");
  await expect(page).toHaveURL(`${originFor("dc")}/`);
  expect((await context.cookies(originFor("dc"))).filter((c) => c.name === SESSION_COOKIE)).toHaveLength(1);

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
