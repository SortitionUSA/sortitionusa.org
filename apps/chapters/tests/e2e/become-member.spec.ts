import { test, expect, type Page } from "@playwright/test";
import { WEBSITE_ORIGIN, chapterContext, confirmSignup, originFor } from "./helpers";

/**
 * account.becomeMember takes the chapter from the form, not from the host it
 * answers on: /join is on the main website, joining a chapter it names. So the
 * form is the attack surface, and these submit what the page would never
 * offer. Here rather than in tests/integration because actions only run
 * inside an Astro build.
 */

/** Points the /join form at `slug`, as a hand-edited submission would. */
async function forgeChapter(page: Page, slug: string): Promise<void> {
  await page.locator("form.join-form").evaluate((form, value) => {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = "chapter";
    input.value = value;
    form.appendChild(input);
  }, slug);
}

async function joinAs(page: Page, first: string, last: string): Promise<void> {
  await page.fill("#firstName", first);
  await page.fill("#lastName", last);
  await page.click('button[type="submit"]:not(.site-header *)');
}

/** The status of a same-origin POST to the action's RPC endpoint, as the page would send it. */
function postAction(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const body = new FormData();
    body.set("firstName", "Anne");
    body.set("lastName", "Onymous");
    const response = await fetch("/_actions/account.becomeMember", { method: "POST", body });
    return response.status;
  });
}

test("becoming a member needs a session", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();
  await page.goto(`${WEBSITE_ORIGIN}/`);

  expect(await postAction(page)).toBe(404);

  await context.close();
});

test("naming a chapter that approves its members only asks to join it", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();

  // A national sign-up, whose /join names no chapter, made to name sf.
  await confirmSignup(page, "forges-sf@example.com");
  await forgeChapter(page, "sf");
  await joinAs(page, "Fran", "Forger");
  await expect(page).toHaveURL(`${originFor("sf")}/signup/pending`);

  // No role in sf: /join still offers it, where a member would be sent on.
  await page.goto(`${WEBSITE_ORIGIN}/join?chapter=sf`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Become a member of Sortition USA and SF Chapter",
  );

  await context.close();
});

for (const slug of ["nyc", "no-such-chapter"]) {
  test(`naming a chapter that can't be joined (${slug}) makes a national member only`, async ({
    browser,
  }) => {
    const context = await chapterContext(browser, "accounts");
    const page = await context.newPage();

    await confirmSignup(page, `forges-${slug}@example.com`);
    await forgeChapter(page, slug);
    await joinAs(page, "Nat", "Ional");
    // Handed to no chapter: /join greets the new member where they are.
    await expect(page).toHaveURL(new RegExp(`^${WEBSITE_ORIGIN}/join`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome to Sortition USA");

    await context.close();
  });
}
