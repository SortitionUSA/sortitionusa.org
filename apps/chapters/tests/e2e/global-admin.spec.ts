import { test, expect, type Page } from "@playwright/test";
import {
  ROOT_DOMAIN,
  WEBSITE_ORIGIN,
  chapterContext,
  loginAs,
  loginFromHere,
  originFor,
  signupAs,
  accountMenu,
} from "./helpers";

/**
 * A chapter's card on /admin/chapters, which names it by its host: its name is in the rename
 * field. An active chapter's is its section of the map, a dialog opened as the map or the list would;
 * a deactivated one's is in the list under the map.
 */
async function chapterCard(page: Page, slug: string) {
  const host = `${slug}.${ROOT_DOMAIN}`;
  const section = page.locator("dialog.chapter-dialog").filter({ hasText: host });
  if ((await section.count()) === 0)
    return page.locator(".deactivated .chapter-card").filter({ hasText: host });
  const id = await section.getAttribute("id");
  await page.evaluate((hash) => (location.hash = hash), id!);
  return section.locator(".chapter-card").filter({ hasText: host });
}

// The global admin is the main website's (apps/website's src/pages/admin), signed in to through
// the accounts host's handoff, as a chapter's admin is: each test signs in on the accounts host,
// then goes to the website, which aligns with it.

test("a global admin can add a chapter and see it listed", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await page.getByRole("button", { name: "Add a chapter" }).click();
  await page.fill("#slug", "boston");
  await page.fill("#displayName", "Boston Chapter");
  await page.click('button[type="submit"]:has-text("Add")');

  // It comes back by a redirect, opening the new chapter, so reloading adds nothing twice.
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/chapters#chapter-boston`);
  const added = page.getByRole("dialog", { name: "Boston Chapter" });
  await expect(added).toBeVisible();
  // Focus starts on its close button, not on the dialog around it.
  await expect(added.getByRole("button", { name: "Close" })).toBeFocused();
  await page.reload();
  await expect(page.getByRole("dialog", { name: "Add a chapter" })).toBeHidden();

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await expect((await chapterCard(page, "boston")).locator('input[name="displayName"]')).toHaveValue(
    "Boston Chapter",
  );

  // The new chapter is immediately routable.
  const chapterCtx = await chapterContext(browser, "boston");
  const chapterPage = await chapterCtx.newPage();
  await chapterPage.goto("/");
  await expect(chapterPage.locator("h1")).toContainText("Boston Chapter");

  await context.close();
  await chapterCtx.close();
});

test("the admin bar's Global admin leads to its chapters, not the website's home", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await page.getByRole("link", { name: "Global admin", exact: true }).click();
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/chapters`);

  await context.close();
});

test("a global admin can import chapters from a spreadsheet", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await page.getByRole("button", { name: "Import CSV" }).click();
  await page.setInputFiles("#file", {
    name: "chapters.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      [
        "state_code,state_name,goal,cochairs,platform,platform_url,chapter_level,Sponsored",
        'WY,Wyoming,Local Meet Ups,"Ann A, Ben B, Cat C",Sign Up Form,https://forms.gle/abc,1 - Starting Chapter,',
        "MT,Montana,,,,,3 - Leading Chapter,",
      ].join("\n"),
    ),
  });
  await page.click('button[type="submit"]:has-text("Import")');

  await expect(page.getByRole("status")).toContainText("Added Wyoming, Montana.");
  await expect(page.getByRole("status")).toContainText("Cat C was left out");

  const chapterCtx = await chapterContext(browser, "wy");
  const chapterPage = await chapterCtx.newPage();
  await chapterPage.goto("/");
  await expect(chapterPage.locator("h1")).toContainText("Wyoming");

  await context.close();
  await chapterCtx.close();
});

test("a global admin can rename a chapter, and its site follows", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await page.getByRole("button", { name: "Add a chapter" }).click();
  await page.fill("#slug", "austin");
  await page.fill("#displayName", "Austin Chpater");
  await page.click('button[type="submit"]:has-text("Add")');

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  const card = await chapterCard(page, "austin");
  // The rename field is behind the name's pencil.
  await expect(card.locator('input[name="displayName"]')).toBeHidden();
  await card.locator("summary").click();
  // The field takes the card's place, focused, and Cancel puts it back.
  await expect(card.locator("summary")).toBeHidden();
  await expect(card.getByRole("link", { name: "Manage" })).toBeHidden();
  await expect(card.locator('input[name="displayName"]')).toBeFocused();
  expect(
    await card
      .locator('input[name="displayName"]')
      .evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd]),
  ).toEqual([0, "Austin Chpater".length]);
  await card.getByRole("link", { name: "Cancel" }).click();
  await expect(card.locator('input[name="displayName"]')).toBeHidden();
  await expect(card.locator("summary")).toBeFocused();
  // Escape cancels too, and what was typed doesn't survive it.
  await card.locator("summary").click();
  await card.locator('input[name="displayName"]').fill("Not this");
  await page.keyboard.press("Escape");
  await expect(card.locator('input[name="displayName"]')).toBeHidden();
  await expect(card.locator("summary")).toBeFocused();
  await expect(card.locator('input[name="displayName"]')).toHaveValue("Austin Chpater");

  // A refused rename says why in a dialog of its own, not behind the chapter's, which stays shut.
  await card.locator("summary").click();
  await card
    .locator('input[name="chapterId"]')
    .first()
    .evaluate((input: HTMLInputElement) => (input.value = "no-such-chapter"));
  await card.locator('button:has-text("Rename")').click();
  const refusal = page.getByRole("dialog", { name: "That didn't save" });
  await expect(refusal).toContainText("That chapter no longer exists.");
  await expect(page.locator("dialog.chapter-dialog[open]")).toHaveCount(0);
  await refusal.getByRole("button", { name: "Close" }).click();

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await chapterCard(page, "austin");
  await card.locator("summary").click();
  await card.locator('input[name="displayName"]').fill("Austin Chapter");
  await card.locator('button:has-text("Rename")').click();

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await expect((await chapterCard(page, "austin")).locator('input[name="displayName"]')).toHaveValue(
    "Austin Chapter",
  );

  // The name is the chapter's heading; the subdomain it is reached at is not
  // part of the rename, so the site is still exactly where it was.
  const chapterCtx = await chapterContext(browser, "austin");
  const chapterPage = await chapterCtx.newPage();
  await chapterPage.goto("/");
  await expect(chapterPage.locator("h1")).toContainText("Austin Chapter");

  await context.close();
  await chapterCtx.close();
});

test("a global admin can remove a chapter, taking its site offline", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await page.getByRole("button", { name: "Add a chapter" }).click();
  await page.fill("#slug", "portland");
  await page.fill("#displayName", "Portland Chapter");
  await page.click('button[type="submit"]:has-text("Add")');

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  const card = await chapterCard(page, "portland");
  await card.locator('button:has-text("Deactivate")').click();
  await expect(page.getByRole("status")).toHaveText(
    "Chapter deactivated. It's listed under Deactivated chapters.",
  );

  const chapterCtx = await chapterContext(browser, "portland");
  const chapterPage = await chapterCtx.newPage();
  await chapterPage.goto("/");
  await expect(chapterPage.locator("h1")).toContainText("This site isn't available");

  await context.close();
  await chapterCtx.close();
});

test("an active chapter links to its site and to managing it; a removed one does neither", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await page.getByRole("button", { name: "Add a chapter" }).click();
  await page.fill("#slug", "denver");
  await page.fill("#displayName", "Denver Chapter");
  await page.click('button[type="submit"]:has-text("Add")');
  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await (await chapterCard(page, "denver")).locator('button:has-text("Deactivate")').click();

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  const removed = await chapterCard(page, "denver");
  await expect(removed).toContainText("(removed)");
  await expect(
    removed.getByRole("link", { name: new RegExp(`^(denver\\.${ROOT_DOMAIN}|Manage)$`) }),
  ).toHaveCount(0);

  // The header names the global admin, and its links are the admin's own.
  const header = page.locator("header.site-header");
  await expect(header).toContainText("Global admin");
  await expect(header.getByRole("link", { name: "Chapter map" })).toHaveCount(0);

  const dc = await chapterCard(page, "dc");
  await expect(dc).not.toContainText("(active)");
  await expect(dc.getByRole("link", { name: `dc.${ROOT_DOMAIN}` })).toHaveAttribute("href", originFor("dc"));

  // Manage is the SSO handoff: it lands signed in on the chapter's own admin.
  await dc.getByRole("link", { name: "Manage" }).click();
  await expect(page).toHaveURL(`${originFor("dc")}/settings`);
  await expect(accountMenu(page)).toContainText("global@example.com");

  await context.close();
});

test("each chapter opens as a dialog of its own over the map, and closes back to it", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  const dialog = page.getByRole("dialog", { name: "DC Chapter" });
  const opener = page.locator(".chapter-list").getByRole("link", { name: /DC Chapter/ });
  await opener.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Manage DC Chapter" })).toBeVisible();

  // Its × closes it, takes its hash away, and hands focus back to what opened it.
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/chapters`);
  await expect(opener).toBeFocused();

  // So the same link opens it again, and Escape closes it as well.
  await opener.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/chapters`);

  // A link to it opens it as the page loads, as does the map's link to its state, DC's only chapter.
  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters#chapter-dc`);
  await expect(dialog).toBeVisible();
  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters#DC`);
  await expect(dialog).toBeVisible();

  await context.close();
});

test("a global admin can grant global admin, and revoke it once they confirm", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/roles`);
  await page.getByRole("button", { name: "Grant…" }).click();
  await page.getByRole("button", { name: "Global admin", exact: true }).click();
  await page.fill("#email", "second-root@example.com");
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
  await page.fill("#email", "self-check-root@example.com");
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
  await signupAs(applicantPage, "sf-applicant@example.com");
  await expect(applicantPage).toHaveURL(/\/signup\/pending/);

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
  await expect(memberPage).toHaveURL(`${originFor("dc")}/`);

  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/members?q=${tag}`);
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
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/members?q=${tag}`);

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

  // Signed out everywhere, so the member's own browser can't join again.
  await memberPage.goto(`${WEBSITE_ORIGIN}/join`);
  await expect(memberPage).toHaveURL(/\/login\?site=website&return=%2Fjoin$/);
  await memberPage.goto(`${WEBSITE_ORIGIN}/`);
  const rejoin = await memberPage.evaluate(async () => {
    const body = new FormData();
    body.set("firstName", "Back");
    body.set("lastName", "Again");
    return (await fetch("/_actions/account.becomeMember", { method: "POST", body })).status;
  });
  expect(rejoin).toBe(404);

  // Lifting the block takes the address off the list, and gives nothing back.
  await page.goto(`${WEBSITE_ORIGIN}/admin/members`);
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

  const response = await page.goto(`${WEBSITE_ORIGIN}/admin/members`);
  expect(response!.status()).toBe(403);

  await context.close();
});

test("signing in from a global admin page comes back to it", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();

  await page.goto(`${WEBSITE_ORIGIN}/admin/members?q=example`);
  await expect(page).toHaveURL(/\/login\?site=website&return=%2Fadmin%2Fmembers%3Fq%3Dexample$/);
  await loginFromHere(page, "global@example.com");

  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/admin/members?q=example`);

  await context.close();
});

test("deleting a chapter from its admin page takes its whole address", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${WEBSITE_ORIGIN}/admin/chapters`);
  await page.getByRole("button", { name: "Add a chapter" }).click();
  await page.fill("#slug", "shortlived");
  await page.fill("#displayName", "Shortlived Chapter");
  await page.click('button[type="submit"]:has-text("Add")');

  await page.goto(`${originFor("shortlived")}/settings`);
  await page.fill("#address", "shortlived");
  await page.getByRole("button", { name: "Delete chapter" }).click();
  await expect(page.locator('[role="alert"]')).toContainText("nothing was deleted");

  await page.fill("#address", new URL(originFor("shortlived")).host);
  await page.getByRole("button", { name: "Delete chapter" }).click();
  await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/chapters`);

  await context.close();
});
