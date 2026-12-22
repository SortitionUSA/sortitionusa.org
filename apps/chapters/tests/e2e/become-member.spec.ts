import { test, expect } from "@playwright/test";
import { WEBSITE_ORIGIN, chapterContext, followSignInLink, submitSignup } from "./helpers";

/**
 * /join takes the chapter from its own address, not from the host it answers on: it is on the
 * main website, joining a chapter it names. So the address is the attack surface, and these name
 * chapters the page would never link to.
 */

for (const slug of ["nyc", "no-such-chapter"]) {
  test(`naming a chapter that can't be joined (${slug}) makes a national member only`, async ({
    browser,
  }) => {
    const context = await chapterContext(browser, "accounts");
    const page = await context.newPage();

    const email = `forges-${slug}@example.com`;
    await submitSignup(page, email, `${WEBSITE_ORIGIN}/join?chapter=${slug}`);
    await expect(page).toHaveURL(/step=confirm/);
    await expect(page).not.toHaveURL(/chapter=/);
    await followSignInLink(page, email);
    await expect(page).toHaveURL(/step=welcome/);
    await expect(page).not.toHaveURL(/chapter=/);
    await page.getByRole("button", { name: "Skip" }).click();
    await expect(page).toHaveURL(/step=next/);
    // On to the members' home, whose first steps offer a chapter.
    await page.getByRole("link", { name: "Explore!" }).click();
    await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/members`);
    await expect(page.getByRole("link", { name: "Join or start a chapter" })).toBeVisible();

    await context.close();
  });
}

test("nothing past signing up is open until the address is confirmed", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();

  await submitSignup(page, "unconfirmed@example.com");
  await expect(page).toHaveURL(/step=confirm/);
  for (const step of ["welcome", "next"]) {
    await page.goto(`${WEBSITE_ORIGIN}/join?step=${step}`);
    await expect(page).toHaveURL(`${WEBSITE_ORIGIN}/join?`);
  }

  await context.close();
});
