import { test, expect } from "@playwright/test";
import {
  SESSION_COOKIE,
  WEBSITE_ORIGIN,
  chapterContext,
  cookiesOn,
  followSignInLink,
  loginAs,
  loginFromHere,
  openAccount,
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
  await expect(page).toHaveURL(/step=confirm/);
  await followSignInLink(page, "new-sf-member@example.com");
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

test("joining Sortition USA alone ends on the members' home, and a chapter can be joined later", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();

  // No chapter named: the accounts host's /signup leads to the website's /join.
  await submitSignup(page, "new-national-member@example.com", "/signup", { news: true });
  // Not signed in, and no further, until the emailed link confirms the address.
  await expect(page.getByRole("status")).toContainText(
    "We’ve sent you a link to confirm your email address.",
  );
  await followSignInLink(page, "new-national-member@example.com");
  await expect(page).toHaveURL(/step=welcome/);
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page).toHaveURL(/step=next/);
  await page.getByRole("link", { name: "Explore!" }).click();
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/members`);
  await expect(page.getByRole("heading", { name: "Welcome Members" })).toBeVisible();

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
  await expect(page).toHaveURL(/step=next/);

  await page.goto(`${originFor("dc")}/members`);
  await expect(page).toHaveURL(`${originFor("dc")}/members`);

  await context.close();
});

test("joining a chapter signed in, after it was opened, signs them in there", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  const session = async () => (await cookiesOn(context, "dc")).filter((c) => c.name === SESSION_COOKIE);

  await signupAs(page, "opened-dc-first@example.com", `${WEBSITE_ORIGIN}/join`);
  // Opened before joining it: the chapter looks, finds no role there, and remembers it looked.
  await page.goto("/");
  await expect(page).toHaveURL(`${originFor("dc")}/`);
  expect(await session()).toHaveLength(0);

  // The stamps count whole seconds, and a chapter looks again only for news newer than its own.
  await page.waitForTimeout(1100);
  await submitSignup(page, "opened-dc-first@example.com", `${WEBSITE_ORIGIN}/join?chapter=dc`);
  await expect(page).toHaveURL(/step=welcome/);

  await page.goto("/");
  await expect(page).toHaveURL(`${originFor("dc")}/`);
  expect(await session()).toHaveLength(1);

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
  // Told what a new address is told: nothing says the address has an account.
  await expect(page).toHaveURL(/step=confirm/);

  const ownerPage = await owner.newPage();
  await openAccount(ownerPage);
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
  await expect(page).toHaveURL(/step=confirm/);
  await expect(page).toHaveURL(/chapter=dc/);

  await context.close();
});

test("a new member answers the questionnaire, then says how they'll contribute, once the address is confirmed", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();

  await submitSignup(page, "answers@example.com");
  await followSignInLink(page, "answers@example.com");
  await page.fill("#location", "Tucson");
  // Words of one's own are asked for only beside "Other", for a list and for a checkbox.
  const words = page.getByLabel("Race or ethnicity, in your own words");
  await expect(words).toBeDisabled();
  await page.getByLabel("White", { exact: true }).check();
  await page.getByLabel("Other", { exact: true }).check();
  await words.fill("Roma");
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page).toHaveURL(/step=next/);

  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("alert")).toHaveText("Choose at least one way you'll contribute.");
  await page.check('input[name="contribute"][value="volunteering"]');
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("status")).toContainText("We’ve saved your answer.");

  // What they said is on their account, to change.
  await page.goto(`${WEBSITE_ORIGIN}/account`);
  const about = page.locator("#about-you");
  await expect(about.getByLabel("City or town")).toHaveValue("Tucson");
  await expect(about.getByLabel("White", { exact: true })).toBeChecked();
  await expect(words).toHaveValue("Roma");
  await about.getByLabel("Year of birth").fill("1980");
  await about.getByLabel("Other", { exact: true }).uncheck();
  await about.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  await expect(about.getByLabel("Year of birth")).toHaveValue("1980");
  await expect(about.getByLabel("Other", { exact: true })).not.toBeChecked();

  await context.close();
});

test("a join left at the welcome carries on at each sign-in until the questionnaire is answered or skipped", async ({
  browser,
}) => {
  const email = "leaves-early@example.com";
  const welcome = `${WEBSITE_ORIGIN}/join?chapter=dc&step=welcome`;
  const first = await chapterContext(browser, "dc");
  const page = await first.newPage();
  await submitSignup(page, email);
  await followSignInLink(page, email);
  await expect(page).toHaveURL(/step=welcome/);
  // Signed in still, /join itself carries on, rather than sending a member on.
  await page.goto(`${WEBSITE_ORIGIN}/join`);
  await expect(page).toHaveURL(welcome);
  await first.close();

  // Signing in from the chapter, somewhere else: back to the welcome, not the chapter.
  const second = await chapterContext(browser, "dc");
  const again = await second.newPage();
  await loginAs(again, email);
  await expect(again).toHaveURL(welcome);
  await again.getByRole("button", { name: "Skip" }).click();
  await expect(again).toHaveURL(/step=next/);
  await second.close();

  // Skipped: the join is over, and a sign-in goes where it was for.
  const third = await chapterContext(browser, "dc");
  const after = await third.newPage();
  await loginAs(after, email);
  await expect(after).toHaveURL(`${originFor("dc")}/`);
  await third.close();
});

test("a member who isn't signed in joins a chapter by logging in, and returns to it", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();

  await page.goto("/");
  await page.getByRole("link", { name: "Join", exact: true }).click();
  await page.getByRole("button", { name: "I’m already a member" }).click();
  await loginFromHere(page, "member-nyc@example.com");
  await expect(page).toHaveURL(`${originFor("dc")}/`);
  expect((await cookiesOn(context, "dc")).filter((c) => c.name === SESSION_COOKIE)).toHaveLength(1);
  await page.goto("/members");
  await expect(page).toHaveURL(`${originFor("dc")}/members`);

  await context.close();
});

test("a member joins a chapter that approves its members by logging in, and is told it has yet to", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "sf");
  const page = await context.newPage();

  await page.goto("/signup");
  await page.getByRole("button", { name: "I’m already a member" }).click();
  await loginFromHere(page, "member-nyc@example.com");
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/join?chapter=sf&step=next&pending=1`);
  await expect(page.getByRole("status").first()).toContainText("An organizer needs to approve your request");

  await context.close();
});

test("a link to a chapter's sign-up joins nobody signed in until they press the button", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await signupAs(page, "follows-a-link@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/join?chapter=dc`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("DC Chapter membership");
  await page.goto(`${originFor("dc")}/`);
  await expect(page.getByRole("link", { name: "Join", exact: true })).toBeVisible();

  // As when the emailed link is opened in another browser than the one that asked for it.
  await page.waitForTimeout(1100);
  await page.goto(`${WEBSITE_ORIGIN}/join?chapter=dc`);
  await page.getByRole("button", { name: "I’m already a member" }).click();
  await expect(page).toHaveURL(`${originFor("dc")}/`);
  await expect(page.getByRole("link", { name: "Join", exact: true })).toHaveCount(0);

  await context.close();
});

test("a member logging in from /join with no chapter goes to the members' home", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();

  await page.goto(`${WEBSITE_ORIGIN}/join`);
  await page.getByRole("button", { name: "I’m already a member" }).click();
  await loginFromHere(page, "editor@example.com");
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/members`);

  await context.close();
});

test("someone who says they're a member, then signs up instead, still gets the welcome", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  const email = "not-a-member-after-all@example.com";

  await page.goto("/signup");
  await page.getByRole("button", { name: "I’m already a member" }).click();
  await page.waitForURL(/\/login/);
  await submitSignup(page, email);
  await expect(page).toHaveURL(/step=confirm/);
  await followSignInLink(page, email);
  await expect(page).toHaveURL(/step=welcome/);

  await context.close();
});
