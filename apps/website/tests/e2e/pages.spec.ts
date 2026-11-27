import { expect, test } from "@playwright/test";

// The content is static and checked by reading it; what can break unseen is
// whether a page renders at all, with its skin and the files it points at.
const PAGES = ["/", "/leadership", "/chapters", "/skins", "/act", "/coming-soon"];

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
