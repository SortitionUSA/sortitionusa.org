import { test, expect, type Page } from "@playwright/test";
import {
  ROOT_DOMAIN,
  WEBSITE_ORIGIN,
  chapterContext,
  followSignInLink,
  loginAs,
  loginFromHere,
  originFor,
  signupAs,
  submitSignup,
} from "./helpers";

/**
 * Adds a chapter as the global admin does, on the main website's /admin/chapters, which comes back
 * by a redirect saying so.
 */
async function addChapter(page: Page, slug: string, name: string) {
  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await page.fill("#slug", slug);
  await page.fill("#displayName", name);
  await page.click('button[type="submit"]:has-text("Add")');
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/chapters?added=1`);
}

/** Publishes a chapter from its row on /admin/chapters, where a new one is listed until then. */
async function publishChapter(page: Page, name: string) {
  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await page.getByRole("button", { name: `Publish ${name}` }).click();
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/chapters?published=1`);
}

/** A chapter in the list beside the map, on whichever of its pages, where a new one with no state set is listed too. */
function listed(page: Page, name: string) {
  return page.locator(".chapter-list a", { hasText: name });
}

// The global admin is the main website's (apps/website's src/pages/admin), signed in to through the accounts host's handoff, as a chapter's admin is:
// each test signs in on the accounts host, then goes to the website, which aligns with it.

test("a chapter a global admin adds is listed and public once published", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await addChapter(page, "boston", "Boston Chapter");
  await expect(page.getByRole("status")).toContainText("Chapter added.");
  // It came back by a redirect, so reloading adds nothing twice.
  await page.reload();
  await expect(page.locator(".form-error")).toHaveCount(0);
  await page.goto(`${WEBSITE_ORIGIN}/chapters`);
  await expect(listed(page, "Boston Chapter")).toHaveCount(0);

  // Until then a visitor is refused, and offered the log-in its chair needs.
  const chapterCtx = await chapterContext(browser, "boston");
  const chapterPage = await chapterCtx.newPage();
  expect((await chapterPage.goto("/"))?.status()).toBe(403);
  await expect(chapterPage.locator("main").getByRole("link", { name: /log in/i })).toBeVisible();
  expect((await chapterPage.goto("/signup"))?.status()).toBe(404);
  await page.goto(`${originFor("boston")}/`);
  await expect(page.getByRole("note")).toContainText("isn’t published yet");

  await publishChapter(page, "Boston Chapter");
  await expect(page.getByRole("status")).toHaveText("Chapter published.");
  await expect(page.getByRole("button", { name: "Publish Boston Chapter" })).toHaveCount(0);
  await page.goto(`${WEBSITE_ORIGIN}/chapters`);
  await expect(listed(page, "Boston Chapter")).toHaveCount(1);
  await chapterPage.goto("/");
  await expect(chapterPage.locator("h1")).toContainText("Boston Chapter");

  await context.close();
  await chapterCtx.close();
});

test("the chapter tools are the global admin's alone", async ({ browser }) => {
  // A chapter's own admin, but not the global admin.
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  const response = await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  expect(response?.status()).toBe(403);

  await context.close();
});

test("a refused chapter says why under the form it came from", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  // nyc is taken and isn't a USPS code, so it's the subdomain check that answers.
  await page.fill("#slug", "nyc");
  await page.fill("#displayName", "Another NYC");
  await page.click('button[type="submit"]:has-text("Add")');

  const section = page.locator("section", { has: page.getByRole("heading", { name: "Add a chapter" }) });
  await expect(section).toContainText("That subdomain is already in use.");

  await context.close();
});

test("the sidebar's Admin leads to its people, and the account menu leads to the admin", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/teams`);
  await page.locator(".admin-sidebar").getByRole("link", { name: "Admin", exact: true }).click();
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/people`);

  // From any page of the site, once it has asked the accounts host who is signed in.
  await page.goto(`${WEBSITE_ORIGIN}/about`);
  await page.locator(".site-header .account-menu summary").click();
  await page.locator(".account-menu").getByRole("link", { name: "Admin", exact: true }).click();
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/people`);

  await context.close();
});

test("a local chapter can't take a USPS code as its subdomain", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await page.fill("#slug", "la");
  await page.fill("#displayName", "Los Angeles Chapter");
  await page.click('button[type="submit"]:has-text("Add")');
  await expect(page.locator(".form-error")).toContainText("kept for state chapters");

  await context.close();
});

test("a global admin can import chapters from a spreadsheet", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await page.setInputFiles("#file", {
    name: "chapters.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      [
        "state_code,state_name,locality,subdomain,goal,cochairs,platform,platform_url,chapter_level,Sponsored",
        'WY,Wyoming,,,Local Meet Ups,"Ann Arbor <wy-ann@example.org>, wy-ben@example.org, wy-cat@example.org",Sign Up Form,https://forms.gle/abc,1 - Starting Chapter,',
        "MT,Montana,Missoula,mso,,,,,3 - Leading Chapter,",
      ].join("\n"),
    ),
  });
  await page.click('button[type="submit"]:has-text("Import")');

  await expect(page.getByRole("status")).toContainText("Added Wyoming, Missoula.");
  // Every chair the sheet names, however many.
  await expect(page.getByRole("status")).toContainText(
    "Made chairs: wy-ann@example.org (wy), wy-ben@example.org (wy), wy-cat@example.org (wy).",
  );

  const chapterCtx = await chapterContext(browser, "wy");
  const chapterPage = await chapterCtx.newPage();
  await chapterPage.goto("/");
  await expect(chapterPage.locator("h1")).toContainText("Wyoming");
  // A handle starts shown to members only, so a visitor isn't told a new chair's.
  await expect(chapterPage.locator(".chapter-people")).toContainText("(co-chair)");
  await expect(chapterPage.getByText("Ann A.")).toHaveCount(0);

  // Named by the public name becoming a chair gave them, from the sheet's names.
  await loginAs(chapterPage, "global@example.com");
  await chapterPage.goto("/");
  await expect(chapterPage.getByText("Ann A.").first()).toBeVisible();

  await context.close();
  await chapterCtx.close();
});

test("a global admin previews a Squarespace contacts export, then imports it", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/people`);
  await page.setInputFiles("#contacts-file", {
    name: "contacts.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      [
        '"Email","First Name","Last Name","Created On","Phone Number","Tags"',
        '"contact-one@example.org","Una","One","March 15, 2024 at 4:42:20 PM PDT","555-0100",""',
        // Larger than Astro's default 1 MiB for an action's body, as a real export is, in a
        // column the import doesn't read.
        `"contact-two@example.org","Tad","Two","January 2, 2023 at 9:00:00 AM PST","","${"tag ".repeat(400_000)}"`,
        '"","Sms","Only","2024-01-01","555-0101",""',
      ].join("\n"),
    ),
  });
  await page.click('button[type="submit"]:has-text("Preview")');

  const section = page.locator("section", { has: page.getByRole("heading", { name: "Import contacts" }) });
  await expect(section).toContainText("make two new accounts, each a member");
  await expect(section).toContainText("Skipped, with no email address: row 4.");
  await section.getByRole("button", { name: "Import" }).click();

  await expect(page.getByRole("status").first()).toContainText(
    "Contacts imported: two new members, two of them new accounts.",
  );
  // It came back by a redirect, so reloading imports nothing twice.
  await page.reload();
  await expect(page.locator(".form-error")).toHaveCount(0);

  await context.close();
});

test("a global admin renames a chapter on its settings, and the map and its site follow", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await addChapter(page, "austin", "Austin Chpater");
  await publishChapter(page, "Austin Chpater");
  await page.goto(`${originFor("austin")}/settings`);
  await page.fill("#displayName", "Austin Chapter");
  await page.click('button[type="submit"]:has-text("Save basics")');
  await expect(page.locator(".form-error")).toHaveCount(0);

  await page.goto(`${WEBSITE_ORIGIN}/chapters`);
  await expect(listed(page, "Austin Chapter")).toHaveCount(1);
  await expect(listed(page, "Austin Chpater")).toHaveCount(0);

  // The name is the chapter's heading; the subdomain it is reached at is not
  // part of the rename, so the site is still exactly where it was.
  const chapterCtx = await chapterContext(browser, "austin");
  const chapterPage = await chapterCtx.newPage();
  await chapterPage.goto("/");
  await expect(chapterPage.locator("h1")).toContainText("Austin Chapter");

  await context.close();
  await chapterCtx.close();
});

test("a deleted chapter's site goes offline, and the global admin can reactivate it", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await addChapter(page, "portland", "Portland Chapter");
  await publishChapter(page, "Portland Chapter");
  await page.goto(`${originFor("portland")}/settings`);
  await page.fill("#address", new URL(originFor("portland")).host);
  await page.getByRole("button", { name: "Delete chapter" }).click();
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/chapters`);

  // Under Deactivated chapters, and off the map.
  const deactivated = page.locator(".deactivated li").filter({ hasText: `portland.${ROOT_DOMAIN}` });
  await expect(deactivated).toContainText("Portland Chapter");
  await page.goto(`${WEBSITE_ORIGIN}/chapters`);
  await expect(listed(page, "Portland Chapter")).toHaveCount(0);
  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);

  const chapterCtx = await chapterContext(browser, "portland");
  const chapterPage = await chapterCtx.newPage();
  await chapterPage.goto("/");
  await expect(chapterPage.locator("h1")).toHaveText("Not found");

  await deactivated.getByRole("button", { name: "Reactivate Portland Chapter" }).click();
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/chapters?reactivated=1`);
  await expect(page.getByRole("status")).toHaveText("Chapter reactivated.");
  await expect(page.locator(".deactivated li").filter({ hasText: `portland.${ROOT_DOMAIN}` })).toHaveCount(0);
  await page.goto(`${WEBSITE_ORIGIN}/chapters`);
  await expect(listed(page, "Portland Chapter")).toHaveCount(1);

  await chapterPage.goto("/");
  await expect(chapterPage.locator("h1")).toContainText("Portland Chapter");

  await context.close();
  await chapterCtx.close();
});

test("a global admin can grant global admin, and revoke it once they confirm", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/roles`);
  await page.getByRole("button", { name: "Grant…" }).click();
  await page.getByRole("button", { name: "Global admin", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Grant global admin" })
    .getByLabel("Email")
    .fill("second-root@example.com");
  await page.click('button[type="submit"]:has-text("Grant global admin")');

  await page.goto(`${WEBSITE_ORIGIN}/admin/roles`);
  const row = page.locator("tr").filter({ hasText: "second-root@example.com" });
  await expect(row).toHaveCount(1);

  // The row's icon only asks: cancelling leaves them a global admin.
  const confirm = page.getByRole("dialog", { name: "Revoke second-root@example.com's global admin?" });
  await row.getByRole("button", { name: "Revoke global admin from second-root@example.com" }).click();
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toBeHidden();
  await page.goto(`${WEBSITE_ORIGIN}/admin/roles`);
  await expect(row).toHaveCount(1);

  await row.getByRole("button", { name: "Revoke global admin from second-root@example.com" }).click();
  await confirm.getByRole("button", { name: "Revoke global admin" }).click();
  await page.goto(`${WEBSITE_ORIGIN}/admin/roles`);
  await expect(row).toHaveCount(0);

  await context.close();
});

test("a global admin can't revoke their own global admin", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/roles`);
  const own = page.locator("tr").filter({ has: page.getByText("global@example.com", { exact: true }) });
  await expect(own).toHaveCount(1);
  await expect(own.getByRole("button")).toHaveCount(0);

  // Nor by posting it anyway: another admin's revoke form, pointed at their own id (seed.sql's).
  await page.getByRole("button", { name: "Grant…" }).click();
  await page.getByRole("button", { name: "Global admin", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Grant global admin" })
    .getByLabel("Email")
    .fill("self-check-root@example.com");
  await page.click('button[type="submit"]:has-text("Grant global admin")');
  await page.goto(`${WEBSITE_ORIGIN}/admin/roles`);
  const other = page.locator("tr").filter({ hasText: "self-check-root@example.com" });
  const confirm = page.getByRole("dialog", { name: "Revoke self-check-root@example.com's global admin?" });
  await other.getByRole("button").click();
  await confirm
    .locator('input[name="userId"]')
    .evaluate((input: HTMLInputElement) => (input.value = "user-global"));
  await confirm.getByRole("button", { name: "Revoke global admin" }).click();
  await expect(page.getByText("You can't revoke your own global admin.")).toBeVisible();
  await page.goto(`${WEBSITE_ORIGIN}/admin/roles`);
  await expect(own).toHaveCount(1);

  // Left as it was found, for the specs after this one.
  await other.getByRole("button").click();
  await confirm.getByRole("button", { name: "Revoke global admin" }).click();
  await expect(other).toHaveCount(0);

  await context.close();
});

test("a global admin can grant a role on a specific chapter", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/roles`);
  // Granting asks which kind of role first; Back returns to that choice.
  await page.getByRole("button", { name: "Grant…" }).click();
  const choice = page.getByRole("dialog", { name: "Grant a role" });
  const form = page.getByRole("dialog", { name: "Grant a chapter role" });
  await choice.getByRole("button", { name: "Chapter role" }).click();
  await expect(form).toBeVisible();
  await form.getByRole("button", { name: "Back" }).click();
  await expect(form).toBeHidden();
  await expect(choice).toBeVisible();
  await choice.getByRole("button", { name: "Chapter role" }).click();
  await page.selectOption("#chapterId", { label: "DC Chapter" });
  await page.fill("#email2", "granted-from-global@example.com");
  await page.selectOption("#role", "editor");
  await form.getByRole("button", { name: "Grant chapter role" }).click();

  // Verify on the chapter's own list of its people.
  const dcContext = await chapterContext(browser, "dc");
  const dcPage = await dcContext.newPage();
  await loginAs(dcPage, "admin@example.com");
  await dcPage.goto("/members?q=granted-from-global");
  await expect(
    dcPage.locator("tbody tr", { hasText: "granted-from-global@example.com" }).locator("select"),
  ).toHaveValue("editor");

  await context.close();
  await dcContext.close();
});

test("an approval-required signup can be approved by a chapter admin", async ({ browser }) => {
  // The SF chapter is seeded with requires_approval = 1.
  const applicantContext = await chapterContext(browser, "sf");
  const applicantPage = await applicantContext.newPage();
  await submitSignup(applicantPage, "sf-applicant@example.com");
  await applicantPage.waitForURL(/step=confirm/);
  await followSignInLink(applicantPage, "sf-applicant@example.com");
  await applicantPage.getByRole("button", { name: "Skip" }).click();
  // A national member at once; the chapter's admins approve the rest.
  await expect(applicantPage.getByRole("status").first()).toContainText(
    "An organizer needs to approve your request before you join SF Chapter.",
  );

  const adminContext = await chapterContext(browser, "accounts");
  const adminPage = await adminContext.newPage();
  await loginAs(adminPage, "global@example.com");

  // Global admins can act on any chapter's people via the SSO handoff.
  const sfContext = await chapterContext(browser, "sf");
  const sfPage = await sfContext.newPage();
  await loginAs(sfPage, "global@example.com");
  await sfPage.goto("/members");

  const row = sfPage.locator("tbody tr", { hasText: "sf-applicant@example.com" });
  await expect(row).toContainText("applicant");
  await row.locator('button:has-text("Approve")').click();

  // One row still, and a member's now.
  await expect(row).toHaveCount(1);
  await expect(row.locator("select")).toHaveValue("member");

  await applicantContext.close();
  await adminContext.close();
  await sfContext.close();
});

test("a global admin can find a member and revoke their membership, chapters and all", async ({
  browser,
}) => {
  // A member of their own, so revoking them leaves the seeded accounts alone —
  // and a fresh address each run, since the block outlives the run in the
  // local database if a run stops before unblocking it.
  const tag = `to-revoke-${Date.now()}`;
  const email = `${tag}@example.com`;
  const memberCtx = await chapterContext(browser, "dc");
  const memberPage = await memberCtx.newPage();
  await signupAs(memberPage, email);
  await expect(memberPage).toHaveURL(`${WEBSITE_ORIGIN}/members`);

  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/people?q=${tag}`);
  const row = page.locator("tr", { hasText: email });
  await expect(row).toHaveCount(1);
  // A date, without pinning which day: the row was written on the server's clock.
  await expect(row).toContainText(/[A-Z][a-z]{2} \d{1,2}, \d{4}/);

  // The row's icon only asks, in a dialog naming what goes with it, which Cancel closes, leaving
  // the list as it was.
  await row.getByRole("link", { name: /^Revoke membership/ }).click();
  const confirm = page.getByRole("dialog", { name: /^Revoke .*membership\?$/ });
  await expect(confirm).toBeVisible();
  await expect(confirm).toContainText(email);
  await expect(confirm.getByText("loses member in DC Chapter", { exact: true })).toHaveCount(1);
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toBeHidden();
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/people?q=${tag}`);

  await row.getByRole("link", { name: /^Revoke membership/ }).click();
  await confirm.getByRole("button", { name: "Revoke membership" }).click();

  await expect(page.getByRole("status")).toHaveText("Membership revoked, and the address blocked.");
  await expect(page).toHaveURL(new RegExp(`q=${tag}`));
  const blocked = page.locator("section", { hasText: "Blocked addresses" });
  await expect(page.getByText("No members match that search.")).toBeVisible();
  await expect(blocked.locator("tr", { hasText: email })).toHaveCount(1);

  // Out of the chapter too: its members' page no longer lists them.
  await page.goto(`${originFor("dc")}/members`);
  await expect(page.locator("body")).not.toContainText(email);

  // Signed out everywhere: /members sends them to join, and joining again as the
  // blocked address is told nothing and makes nothing.
  await memberPage.goto(`${WEBSITE_ORIGIN}/members`);
  await expect(memberPage.getByRole("heading", { level: 1 })).toHaveText("Become a member!");
  await submitSignup(memberPage, email, `${WEBSITE_ORIGIN}/join`, { firstName: "Back", lastName: "Again" });
  await expect(memberPage).toHaveURL(/step=confirm/);
  await page.goto(`${WEBSITE_ORIGIN}/admin/people?q=${tag}`);
  await expect(page.getByText("No members match that search.")).toBeVisible();

  // Lifting the block takes the address off the list, and gives nothing back.
  await page.goto(`${WEBSITE_ORIGIN}/admin/people`);
  await blocked.locator("tr", { hasText: email }).locator('button:has-text("Unblock")').click();
  await expect(page.getByRole("status")).toHaveText("Address unblocked.");
  await expect(blocked.locator("tr", { hasText: email })).toHaveCount(0);

  await memberCtx.close();
  await context.close();
});

test("the member list is the global admin's alone", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");
  // DC's home page reads the database for its photos as it loads; left
  // loading, those reads race the website's handoff write for the SQLite file
  // the two local servers share (playwright.config.ts, `retries`).
  await page.waitForLoadState("networkidle");

  const response = await page.goto(`${WEBSITE_ORIGIN}/admin/people`);
  expect(response!.status()).toBe(403);

  await context.close();
});

test("signing in from a global admin page comes back to it", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();

  await page.goto(`${WEBSITE_ORIGIN}/admin/people?q=example`);
  await expect(page).toHaveURL(/\/login\?site=website&return=%2Fadmin%2Fpeople%3Fq%3Dexample$/);
  await loginFromHere(page, "global@example.com");

  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/people?q=example`);

  await context.close();
});

test("deleting a chapter from its settings takes its whole address", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await addChapter(page, "shortlived", "Shortlived Chapter");

  await page.goto(`${originFor("shortlived")}/settings`);
  await page.fill("#address", "shortlived");
  await page.getByRole("button", { name: "Delete chapter" }).click();
  await expect(page.locator('[role="alert"]')).toContainText("nothing was deleted");

  await page.fill("#address", new URL(originFor("shortlived")).host);
  await page.getByRole("button", { name: "Delete chapter" }).click();
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/chapters`);

  await context.close();
});

test("a member's library suggestion waits for a librarian, who lists it or takes it down", async ({
  browser,
}) => {
  // Each person in their own browser, as switching accounts in one asks to confirm.
  const signedIn = async (email: string) => {
    const context = await chapterContext(browser, "accounts");
    const page = await context.newPage();
    await loginAs(page, email);
    return { context, page };
  };
  const title = "Library check suggestion";
  const tile = (page: Page) => page.locator(".library-tile", { hasText: title });

  // A global admin makes a member a librarian, on /admin/roles.
  const admin = await signedIn("global@example.com");
  await admin.page.goto(`${WEBSITE_ORIGIN}/admin/roles`);
  await admin.page.getByRole("button", { name: "Grant…" }).click();
  await admin.page.getByRole("button", { name: "Librarian", exact: true }).click();
  await admin.page
    .getByRole("dialog", { name: "Grant librarian" })
    .getByLabel("Email")
    .fill("editor@example.com");
  await admin.page.click('button[type="submit"]:has-text("Grant librarian")');
  await expect(admin.page.locator("tr").filter({ hasText: "editor@example.com" })).toHaveCount(1);

  // A member suggests a book, which isn't listed yet. An article would be asked for no image.
  const member = await signedIn("member-nyc@example.com");
  await member.page.goto(`${WEBSITE_ORIGIN}/members/library/suggest?kind=article`);
  await expect(member.page.getByLabel("Image")).toBeDisabled();
  await member.page.goto(`${WEBSITE_ORIGIN}/members/library/suggest?kind=book`);
  await member.page.getByLabel("Title").fill(title);
  await member.page.getByLabel("Link").fill("https://example.org/library-check");
  await member.page.getByLabel("Description").fill("Why it matters.");
  await member.page.getByLabel("Image").setInputFiles({
    name: "cover.png",
    mimeType: "image/png",
    // A 1×1 PNG.
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  // A refused suggestion says why and keeps what was filled in, the image included.
  await member.page.getByLabel("Link").fill("http://example.org/library-check");
  await member.page.getByRole("button", { name: "Suggest it" }).click();
  await expect(member.page.getByRole("alert")).toContainText("starting https://");
  await expect(member.page.getByLabel("Description")).toHaveValue("Why it matters.");
  await member.page.getByLabel("Link").fill("https://example.org/library-check");
  await member.page.getByRole("button", { name: "Suggest it" }).click();
  await expect(member.page.getByRole("status")).toContainText("A librarian will look at your suggestion");
  await member.page.goto(`${WEBSITE_ORIGIN}/library`);
  await expect(tile(member.page)).toHaveCount(0);

  // The librarian's admin is the library's review alone, and approving lists it.
  const librarian = await signedIn("editor@example.com");
  const { page } = librarian;
  await page.goto(`${WEBSITE_ORIGIN}/admin`);
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/library`);
  await expect(page.getByRole("navigation", { name: "Admin" }).getByRole("link")).toHaveText(["Library"]);
  await expect(page.locator(".account-admin")).not.toHaveAttribute("hidden");
  await admin.page.goto(`${WEBSITE_ORIGIN}/admin/people?role=librarian`);
  await expect(admin.page.locator("tr").filter({ hasText: "editor@example.com" })).toContainText("librarian");
  const suggestion = page.locator(".library-suggestion", { hasText: title });

  // Editing opens the item's form in a dialog and saves it without leaving the page. A refused
  // save says why and keeps what was typed.
  await page.evaluate(() => document.body.setAttribute("data-same-page", ""));
  await suggestion.getByRole("link", { name: `Edit “${title}”` }).click();
  const form = page.getByRole("dialog", { name: `Edit “${title}”` });
  await form.getByLabel("Description").fill("Why it matters, edited.");
  await form.getByLabel("Link").fill("http://example.org/library-check");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByRole("alert")).toContainText("starting https://");
  await expect(form.getByLabel("Description")).toHaveValue("Why it matters, edited.");
  await form.getByLabel("Link").fill("https://example.org/library-check");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(suggestion).toContainText("Why it matters, edited.");
  await expect(page.locator("body[data-same-page]")).toHaveCount(1);

  // A form opened before someone else's save is refused, rather than undoing what it never saw.
  await suggestion.getByRole("link", { name: `Edit “${title}”` }).click();
  await expect(form.getByLabel("Title")).toHaveValue(title);
  const other = await librarian.context.newPage();
  await other.goto(`${WEBSITE_ORIGIN}/admin/library`);
  await other.getByRole("link", { name: `Edit “${title}”` }).click();
  const otherForm = other.getByRole("dialog", { name: `Edit “${title}”` });
  await otherForm.getByLabel("Description").fill("Why it matters, edited twice.");
  await otherForm.getByRole("button", { name: "Save" }).click();
  await expect(other.locator(".library-suggestion", { hasText: title })).toContainText("edited twice");
  await other.close();
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByRole("alert")).toContainText("Someone else has changed this item");
  await form.getByRole("button", { name: "Cancel" }).click();
  await suggestion.getByRole("link", { name: `Edit “${title}”` }).click();
  await expect(form.getByLabel("Description")).toHaveValue("Why it matters, edited twice.");
  await form.getByRole("button", { name: "Cancel" }).click();

  // Declining from a page opened before someone else approved it leaves it listed.
  const stale = await librarian.context.newPage();
  await stale.goto(`${WEBSITE_ORIGIN}/admin/library`);
  await suggestion.getByRole("button", { name: "Approve" }).click();
  await expect(suggestion).toHaveCount(0);
  await stale
    .locator(".library-suggestion", { hasText: title })
    .getByRole("button", { name: "Decline" })
    .click();
  await expect(stale.getByRole("alert")).toContainText("already reviewed");
  await stale.close();
  await page.goto(`${WEBSITE_ORIGIN}/library`);
  await expect(tile(page)).toHaveCount(1);

  // Taking it down leaves the library as it was found, as does revoking the role.
  await page.goto(`${WEBSITE_ORIGIN}/admin/library`);
  await page.getByRole("link", { name: `Edit “${title}”` }).click();
  await form.getByRole("button", { name: "Remove" }).click();
  await page
    .getByRole("dialog", { name: `Remove “${title}”?` })
    .getByRole("button", { name: "Remove" })
    .click();
  await page.goto(`${WEBSITE_ORIGIN}/library`);
  await expect(tile(page)).toHaveCount(0);

  await admin.page.goto(`${WEBSITE_ORIGIN}/admin/roles`);
  const row = admin.page.locator("tr").filter({ hasText: "editor@example.com" });
  await row.getByRole("button", { name: "Revoke librarian from editor@example.com" }).click();
  await admin.page
    .getByRole("dialog", { name: "Revoke editor@example.com's librarian?" })
    .getByRole("button", { name: "Revoke librarian" })
    .click();
  await expect(row).toHaveCount(0);

  for (const { context } of [admin, member, librarian]) await context.close();
});
