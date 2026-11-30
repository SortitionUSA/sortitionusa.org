import { expect, test } from "@playwright/test";

// The content is static and checked by reading it; what can break unseen is
// whether a page renders at all, with its skin and the files it points at.
const PAGES = [
  "/",
  "/about",
  "/leadership",
  "/chapters",
  "/subscribe",
  "/donate",
  "/code-of-conduct",
  "/privacy-policy",
  "/skins",
  "/guides/mushroom-forest",
  "/act",
  "/coming-soon",
];

for (const path of PAGES) {
  test(`${path} renders`, async ({ page, baseURL }) => {
    const broken: string[] = [];
    page.on("response", (response) => {
      if (response.url().startsWith(baseURL!) && response.status() >= 400) {
        broken.push(`${response.status()} ${response.url()}`);
      }
    });

    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/Sortition USA/);
    await expect(page.locator("h1")).toBeVisible();

    // A skin's stylesheet is what defines the color variables every page uses.
    const color = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--color-1-dark"),
    );
    expect(color.trim()).not.toBe("");

    await page.waitForLoadState("networkidle");
    expect(broken).toEqual([]);
  });
}

// Built from the database rather than from files in this project, so an empty
// query renders a page that passes everything above.
test("/leadership lists people", async ({ page }) => {
  await page.goto("/leadership");
  await expect(page.locator(".person").first()).toBeVisible();
});
