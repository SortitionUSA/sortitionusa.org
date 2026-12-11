import { test, expect } from "@playwright/test";
import { WEBSITE_ORIGIN, chapterContext, submitSignup } from "./helpers";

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

    await submitSignup(page, `forges-${slug}@example.com`, `${WEBSITE_ORIGIN}/join?chapter=${slug}`);
    await expect(page).toHaveURL(/step=welcome/);
    await expect(page).not.toHaveURL(/chapter=/);
    await page.getByRole("button", { name: "Skip" }).click();
    // In no chapter: offered one.
    await expect(page.getByRole("heading", { name: "Join a chapter" })).toBeVisible();

    await context.close();
  });
}

test("the questionnaire can't be answered without the token joining gave", async ({ browser }) => {
  const context = await chapterContext(browser, "accounts");
  const page = await context.newPage();

  await page.goto(`${WEBSITE_ORIGIN}/join?step=welcome`);
  await expect(page).toHaveURL(/step=next/);

  await context.close();
});
