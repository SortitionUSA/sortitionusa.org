import { expect, test } from "@playwright/test";
import { chapterContext, openAccount, signupAs } from "./helpers";

test("a skin chosen on /account shows at once, and on a chapter's site too", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await signupAs(page, "skin-choice@example.com", "/signup");
  const accent = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--color-1-dark"));

  await page.goto("/");
  const standard = await accent();

  await openAccount(page);
  await page.getByText("Mushroom forest", { exact: true }).click();
  await expect.poll(accent).not.toBe(standard);
  const chosen = await accent();

  await page.goto("/");
  expect(await accent()).toBe(chosen);

  await openAccount(page);
  await expect(page.getByRole("radio", { name: "Mushroom forest" })).toBeChecked();
  await page.getByText("Prince and friends (default)", { exact: true }).click();
  await expect.poll(accent).toBe(standard);

  await context.close();
});
