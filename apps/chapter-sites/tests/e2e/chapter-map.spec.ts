import { test, expect } from "@playwright/test";
import { chapterContext, loginAs, signupAs, originFor, GLOBAL_ORIGIN } from "./helpers";

/**
 * The map is the one page that belongs to no chapter and is still read by
 * people who administer none, so its journey crosses hosts twice: a member
 * finds the link in their own chapter's footer, follows it to the global
 * host, and comes back out to a different chapter. That is why it earns a
 * browser test rather than staying at the integration tier — the checks
 * themselves are pinned there (tests/integration/chapter-map.spec.ts).
 */
test("a plain member follows the map from their chapter to another one", async ({ browser }) => {
  // A member of NYC and nothing else: they hold no capability inside their own
  // chapter, and the global host has no chapter in scope at all.
  const context = await chapterContext(browser, "nyc");
  const page = await context.newPage();
  await loginAs(page, "member-nyc@example.com");

  await page.goto(`${originFor("nyc")}/`);
  await page.click("footer >> text=See all Sortition USA chapters");

  await expect(page).toHaveURL(`${GLOBAL_ORIGIN}/`);
  await expect(page.locator("h1")).toContainText("Sortition USA local chapters");

  // The map carries the same footer, minus the link that brought them here:
  // it would point at the page they are on.
  await expect(page.locator("footer.site-footer")).toBeVisible();
  await expect(page.locator("footer >> text=See all Sortition USA chapters")).toHaveCount(0);

  // Every seeded chapter is drawn and listed, members-only NYC included: the
  // map says where the organization is, and the chapter's own visibility rule
  // still applies when you get there.
  await expect(page.locator("body")).toContainText("DC Chapter");
  await expect(page.locator("body")).toContainText("NYC Chapter");
  await expect(page.locator("body")).toContainText("SF Chapter");

  // California is filled and linked; a state with no chapter is neither.
  await expect(page.locator('svg a[aria-label*="California"]')).toHaveCount(1);
  await expect(page.locator('svg a[aria-label*="Wyoming"]')).toHaveCount(0);

  await page.click('svg a[aria-label*="California"]');
  await expect(page).toHaveURL(new RegExp(`^${originFor("sf")}/?$`));
  await expect(page.locator("h1")).toContainText("SF Chapter");

  await context.close();
});

test("D.C. is reachable through its callout rather than its outline", async ({ browser }) => {
  // D.C. is about four viewBox units across — the outline is unhittable, so
  // the callout bubble is the only way onto that chapter from the map.
  const context = await chapterContext(browser, "local");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto(`${GLOBAL_ORIGIN}/`);
  await page.click("svg a.dc-callout");

  await expect(page).toHaveURL(new RegExp(`^${originFor("dc")}/?$`));
  await expect(page.locator("h1")).toContainText("DC Chapter");

  await context.close();
});

test("someone with no role anywhere is refused the map", async ({ browser }) => {
  // Belonging is what the map is a picture of, so having an account is not
  // enough. `sf` requires approval, so signing up leaves the request pending
  // and grants no role.
  const context = await chapterContext(browser, "sf");
  const page = await context.newPage();
  await signupAs(page, "pending-map@example.com");

  const response = await page.goto(`${GLOBAL_ORIGIN}/`);

  expect(response?.status()).toBe(403);

  await context.close();
});
